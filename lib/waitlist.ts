import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/db/prisma";
import { log } from "@/lib/observability/log";

/** The SiteSetting row the admin's switch writes. */
export const WAITLIST_KEY = "waitlist";

/**
 * While the waitlist is on, the site takes email addresses instead of customers: no new accounts, no purchases. People who already
 * have an account, and the admins, carry on as before.
 *
 * What decides, in this order: the admin's switch (Admin → Waitlist), then `WAITLIST_MODE`, then the default, which is on for the live
 * site and off everywhere else (development, tests, preview deployments).
 */
export function resolveWaitlist(saved: string | null | undefined, e: Record<string, string | undefined> = process.env): boolean {
  if (saved === "on") return true;
  if (saved === "off") return false;
  const raw = e.WAITLIST_MODE?.trim().toLowerCase();
  if (raw) return ["1", "true", "yes", "on"].includes(raw);
  return e.VERCEL_ENV === "production";
}

export const waitlistOn = cache(async (): Promise<boolean> => {
  let saved: string | null = null;
  try {
    saved = (await prisma.siteSetting.findUnique({ where: { key: WAITLIST_KEY } }))?.value ?? null;
  } catch (err) {
    // no database yet (a fresh deployment): the public pages still have to render
    log.warn("waitlist.read_failed", { err });
  }
  return resolveWaitlist(saved);
});
