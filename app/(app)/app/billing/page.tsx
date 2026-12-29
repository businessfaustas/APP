import type { Metadata } from "next";
import Link from "next/link";

import { BillingClient } from "@/components/billing/billing-client";
import { CreditHistory, PaymentHistory } from "@/components/billing/history-tables";
import { PageContainer, PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/session";
import { waitlistOn } from "@/lib/waitlist";
import { planPart } from "@/lib/billing/credits";
import { lowCreditLevel, withBalances } from "@/lib/billing/history";
import { PLANS } from "@/lib/billing/plans";
import { features } from "@/lib/config/env";
import { legalConfig } from "@/lib/config/legal";
import { prisma } from "@/lib/db/prisma";
import { INTL_LOCALE } from "@/lib/i18n/locales";
import { getT } from "@/lib/i18n/server";
import { cn, daysAgo, formatDate } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("billing.title") };
}

const LOW_TONE = { low: "bg-caution-soft", critical: "bg-caution-soft", empty: "bg-stop-soft" } as const;

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const t = await getT();
  const intl = INTL_LOCALE[t.locale];
  const [account, ledger, payments, used] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { stripeCustomerId: true, creditsResetAt: true, packCredits: true, creditsRemaining: true } }),
    prisma.creditLedger.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 30,
      select: { id: true, delta: true, reason: true, createdAt: true },
    }),
    prisma.payment.findMany({ where: { userId: user.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50 }),
    prisma.creditLedger.count({
      where: { userId: user.id, reason: "ANALYSIS", createdAt: { gte: daysAgo(30) } },
    }),
  ]);
  const total = account?.creditsRemaining ?? user.creditsRemaining;
  const bought = Math.min(account?.packCredits ?? 0, total);
  const fromPlan = planPart({ creditsRemaining: total, packCredits: bought });
  const level = lowCreditLevel(total);
  const legal = legalConfig();
  return (
    <PageContainer>
      <PageHeader title={t("billing.title")} description={t("billing.body")} />
      {sp.status === "success" && <p className="bg-go-soft rounded-md px-3 py-2 text-sm">{t("billing.success")}</p>}
      {level !== "ok" && (
        <div
          role="status"
          data-testid="low-credits"
          data-level={level}
          className={cn("flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm", LOW_TONE[level])}
        >
          <span>{t(level === "low" ? "billing.lowLow" : level === "critical" ? "billing.lowCritical" : "billing.lowEmpty", { n: total })}</span>
          <a href="#packs" className="font-medium underline">
            {t("billing.lowAction")}
          </a>
        </div>
      )}
      <div className="bg-card grid divide-y rounded-xl border sm:grid-cols-2 sm:divide-x-0 lg:grid-cols-4 lg:divide-x lg:divide-y-0" data-testid="credit-cards">
        <div className="space-y-1 p-5">
          <div className="label">{t("billing.plan")}</div>
          <div className="text-2xl font-semibold tracking-tight">{t(`pricing.plans.${user.plan}.name`)}</div>
        </div>
        <div className="space-y-1 p-5" data-testid="plan-credits">
          <div className="label">{t("billing.planCredits")}</div>
          <div className="display text-[2.8rem]">{fromPlan}</div>
          <div className="text-muted-foreground text-xs">
            {t("billing.resets", { n: PLANS[user.plan].monthlyCredits })}
            {account?.creditsResetAt ? t("billing.lastReset", { date: formatDate(account.creditsResetAt, intl) }) : ""}
          </div>
        </div>
        <div className="space-y-1 p-5" data-testid="purchased-credits">
          <div className="label">{t("billing.purchasedCredits")}</div>
          <div className="display text-[2.8rem]">{bought}</div>
          <div className="text-muted-foreground text-xs">{t("billing.purchasedHint")}</div>
        </div>
        <div className="space-y-1 p-5">
          <div className="label">{t("billing.reports30")}</div>
          <div className="display text-[2.8rem]">{used}</div>
        </div>
      </div>
      <p className="text-muted-foreground text-sm" data-testid="credits-total">
        {t("billing.totalAvailable", { n: total })}
      </p>
      <div id="packs" className="scroll-mt-24">
        <BillingClient
          plan={user.plan}
          stripeEnabled={features.stripe()}
          hasCustomer={Boolean(account?.stripeCustomerId)}
          paused={user.role !== "ADMIN" && (await waitlistOn())}
        />
      </div>
      <PaymentHistory
        rows={payments}
        t={t}
        intl={intl}
        now={new Date()}
        supportEmail={legal.supportEmail.endsWith("@example.com") ? null : legal.supportEmail}
        showInvoicesNote={Boolean(account?.stripeCustomerId)}
      />
      <CreditHistory rows={withBalances(ledger, total)} t={t} intl={intl} />
      <p className="text-muted-foreground text-xs">
        <Link href="/refunds" className="underline">
          {t("billing.refundPolicy")}
        </Link>
      </p>
    </PageContainer>
  );
}
