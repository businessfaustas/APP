"use client";

import { useState } from "react";
import { toast } from "sonner";

import { BidLoader } from "@/components/icons";
import { PackCard, PackStage, packSequence, SingleCheck } from "@/components/billing/pack-card";
import { Button } from "@/components/ui/button";
import { PACKS, SINGLE_PACK, type PlanId } from "@/lib/billing/plans";
import { useT } from "@/lib/i18n/client";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { rich } from "@/lib/i18n/rich";

async function go(path: string, body?: unknown): Promise<void> {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "");
  window.location.href = data.url;
}

export function BillingClient({
  plan,
  stripeEnabled,
  hasCustomer,
  paused = false,
}: {
  plan: PlanId;
  stripeEnabled: boolean;
  hasCustomer: boolean;
  /** The waitlist is on: nothing can be bought. */
  paused?: boolean;
}) {
  const t = useT();
  const intl = INTL_LOCALE[t.locale];
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t("billing.error"));
      setBusy(null);
    }
  };
  return (
    <div className="space-y-5">
      {paused && (
        <p className="bg-caution-soft rounded-md px-3 py-2 text-sm" data-testid="purchases-paused">
          {t("waitlist.paused")}
        </p>
      )}
      {!stripeEnabled && (
        <p className="bg-muted text-muted-foreground rounded-md px-3 py-2 text-sm">{rich(t("billing.notConfigured"), { vars: <code>STRIPE_*</code> })}</p>
      )}
      <div className="space-y-4">
        <div>
          <div className="text-lg font-semibold tracking-tight">{t("billing.needMore")}</div>
          <div className="text-muted-foreground text-sm">{t("billing.packsBody")}</div>
        </div>
        <PackStage t={t}>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" data-testid="pack-grid">
            {packSequence().map(({ id, prev }) => {
              const p = PACKS[id];
              return (
                <PackCard
                  key={id}
                  pack={p}
                  prev={prev}
                  t={t}
                  intl={intl}
                  action={(cls) => (
                    <Button
                      size="lg"
                      className={cls}
                      disabled={!stripeEnabled || paused || busy !== null}
                      onClick={() => void run(id, () => go("/api/stripe/checkout", { item: id }))}
                    >
                      {busy === id && <BidLoader />} {t("billing.buyPack", { n: p.reports })}
                    </Button>
                  )}
                />
              );
            })}
          </div>
          <SingleCheck
            t={t}
            intl={intl}
            action={(cls) => (
              <Button
                className={cls}
                disabled={!stripeEnabled || paused || busy !== null}
                onClick={() => void run(SINGLE_PACK, () => go("/api/stripe/checkout", { item: SINGLE_PACK }))}
              >
                {busy === SINGLE_PACK && <BidLoader />} {t("pricing.buySingle")}
              </Button>
            )}
          />
        </PackStage>
      </div>
      {hasCustomer && (
        <div className="flex justify-end">
          <Button variant="ghost" disabled={!stripeEnabled || busy !== null} onClick={() => void run("portal", () => go("/api/stripe/portal"))}>
            {plan === "FREE" ? t("billing.manageInvoices") : t("billing.manage")}
          </Button>
        </div>
      )}
    </div>
  );
}
