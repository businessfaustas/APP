import type { Metadata } from "next";

import { JournalClient, type JournalChoice, type JournalDraft, type JournalEntryView } from "@/components/journal/journal-client";
import { PageContainer, PageHeader } from "@/components/page-header";
import { draftFromAnalysis } from "@/lib/analysis/journalDraft";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { NormalizedListing } from "@/lib/domain/schemas";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("journal.title") };
}

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ analysisId?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const t = await getT();
  const rows = await prisma.dealJournalEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const entries: JournalEntryView[] = rows.map((r) => ({
    id: r.id,
    analysisId: r.analysisId,
    vin: r.vin,
    title: r.title,
    purchasedAt: r.purchasedAt?.toISOString() ?? null,
    soldAt: r.soldAt?.toISOString() ?? null,
    notes: r.notes,
    estimatedRepair: r.estimatedRepair,
    estimatedProfit: r.estimatedProfit,
    estimatedResale: r.estimatedResale,
    estimatedMaxBid: r.estimatedMaxBid,
    purchasePrice: r.purchasePrice,
    auctionFeesActual: r.auctionFeesActual,
    transportActual: r.transportActual,
    partsActual: r.partsActual,
    laborActual: r.laborActual,
    otherCostsActual: r.otherCostsActual,
    salePrice: r.salePrice,
  }));

  let prefill: JournalDraft | null = null;
  if (sp.analysisId) {
    const a = await prisma.analysis.findFirst({
      where: { id: sp.analysisId, userId: user.id },
      select: { id: true, inputValue: true, listingSnapshot: true, calc: true },
    });
    if (a) prefill = draftFromAnalysis(a);
  }

  // The auctions already analysed, newest first, for "log a deal from an analysed auction" (light: the form is filled when one is picked).
  const done = await prisma.analysis.findMany({
    where: { userId: user.id, status: "COMPLETED" },
    orderBy: { createdAt: "desc" },
    take: 80,
    select: { id: true, createdAt: true, verdict: true, inputValue: true, listingSnapshot: true },
  });
  const logged = new Set(entries.map((e) => e.analysisId).filter((x): x is string => Boolean(x)));
  const choices: JournalChoice[] = done.map((a) => {
    const l = a.listingSnapshot as NormalizedListing | null;
    return {
      id: a.id,
      title: (l ? [l.year, l.make, l.model].filter(Boolean).join(" ") : "") || a.inputValue.slice(0, 60),
      source: l?.source ?? null,
      lot: l?.lotNumber ?? null,
      verdict: a.verdict,
      createdAt: a.createdAt.toISOString(),
      logged: logged.has(a.id),
    };
  });

  // An auction opened from its report always appears in the list, even when it is older than the ones loaded.
  if (prefill?.analysisId && !choices.some((c) => c.id === prefill.analysisId)) {
    choices.unshift({
      id: prefill.analysisId,
      title: prefill.title,
      source: null,
      lot: null,
      verdict: null,
      createdAt: new Date().toISOString(),
      logged: false,
    });
  }

  return (
    <PageContainer>
      <PageHeader title={t("journal.title")} description={t("journal.body")} />
      <JournalClient entries={entries} prefill={prefill} choices={choices} />
    </PageContainer>
  );
}
