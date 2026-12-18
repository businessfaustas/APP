import "server-only";

import { env } from "@/lib/config/env";
import { sendAlert } from "@/lib/observability/alert";

import { rateLimit } from "./rateLimit";

export class ScrapeCapError extends Error {
  constructor() {
    super("The paid page reader has reached today's limit. Paste the listing text instead, or try again tomorrow.");
    this.name = "ScrapeCapError";
  }
}

export class StealthOffError extends Error {
  constructor() {
    super("Stealth page reads are turned off");
    this.name = "StealthOffError";
  }
}

export type ScrapeUse = "listing" | "extra";
export const EXTRA_SHARE_PERCENT = 70;

/**
 * Daily cap on paid page-reader calls (ScrapingBee / Apify) across all users, so a bug, a loop
 * or an abusive account can't run up the bill. Warns at 80%; at the cap the app falls back to
 * "paste the listing text", which is free.
 *
 * Reading the lot page is what the person asked for, so it comes first: the extras that ride along with an analysis (parts-shop
 * prices, ad photos, listing photos behind a block) may use at most 70% of the day's cap between them, so a busy day of those can't
 * leave a pasted link with nothing to read it.
 */
export async function assertScrapeBudget(use: ScrapeUse = "listing"): Promise<void> {
  const cap = env().SCRAPE_DAILY_CAP;
  if (!cap) return; // 0 = no cap
  if (use === "extra") {
    const extra = await rateLimit("scrape-extra", "all", Math.max(1, Math.floor((cap * EXTRA_SHARE_PERCENT) / 100)), 86_400);
    if (!extra.ok) throw new ScrapeCapError();
  }
  const r = await rateLimit("scrape-global", "all", cap, 86_400);
  if (!r.ok) {
    void sendAlert({
      key: "scrape-cap-hit",
      severity: "critical",
      title: "Paid page-reader daily cap reached",
      body: `${cap} calls today. Users are being asked to paste listing text. Raise SCRAPE_DAILY_CAP to allow more.`,
      throttleMinutes: 360,
    });
    throw new ScrapeCapError();
  }
  if (r.remaining <= cap * 0.2) {
    void sendAlert({
      key: "scrape-cap-80",
      severity: "warning",
      title: "Paid page-reader usage is at 80% of today's cap",
      body: `${cap - r.remaining} of ${cap} calls used.`,
      throttleMinutes: 360,
    });
  }
}

/**
 * The stealth retry: one more read of a lot page the normal reader could not get, through a pricier proxy. It has a daily cap of its
 * own (on top of the general one) because each read costs about three normal ones. Throws when the cap is 0 (turned off) or spent.
 */
export async function assertStealthBudget(): Promise<void> {
  const cap = env().SCRAPE_STEALTH_DAILY_CAP;
  if (cap <= 0) throw new StealthOffError();
  const r = await rateLimit("scrape-stealth", "all", cap, 86_400);
  if (!r.ok) {
    void sendAlert({
      key: "scrape-stealth-cap-hit",
      severity: "warning",
      title: "Stealth page-reader daily cap reached",
      body: `${cap} stealth reads today. Lot pages the normal reader can't get are being sent to "paste the listing text". Raise SCRAPE_STEALTH_DAILY_CAP if ScrapingBee credits allow.`,
      throttleMinutes: 360,
    });
    throw new ScrapeCapError();
  }
  await assertScrapeBudget("listing");
}

export function stealthEnabled(): boolean {
  return env().SCRAPE_STEALTH_DAILY_CAP > 0;
}
