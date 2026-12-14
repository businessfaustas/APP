import "server-only";

import { refundAnalysis } from "@/lib/billing/credits";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * A run that is cut off (the server's time limit, a restart, a crashed worker) never reports back, so its row would say "Running"
 * for ever. Every step writes its progress, so a run that has not moved for this long is dead: it is failed and the credit returned.
 * The longest honest step is about five minutes.
 */
export const STALE_RUNNING_MS = 12 * 60_000;
/** Queued runs may wait for a free slot behind a big batch, so they get longer. */
export const STALE_QUEUED_MS = 30 * 60_000;

/** English, translated in the UI (the "interrupted" text next to "timedOut" in the generated messages). */
export const INTERRUPTED_MESSAGE = "The analysis was interrupted before it finished.";

interface Row {
  status: string;
  currentStep: string | null;
  updatedAt: Date;
}

/** One that waits for the user's details is not stuck: it is the user's turn (those expire after a day, in the maintenance job). */
export function isStale(a: Row, now: Date = new Date()): boolean {
  if (a.currentStep === "NEEDS_INPUT") return false;
  const quiet = now.getTime() - a.updatedAt.getTime();
  return (a.status === "RUNNING" && quiet > STALE_RUNNING_MS) || (a.status === "QUEUED" && quiet > STALE_QUEUED_MS);
}

function staleWhere(now: Date): Prisma.AnalysisWhereInput {
  return {
    OR: [
      {
        status: "RUNNING",
        updatedAt: { lt: new Date(now.getTime() - STALE_RUNNING_MS) },
        AND: [{ OR: [{ currentStep: null }, { currentStep: { not: "NEEDS_INPUT" } }] }],
      },
      { status: "QUEUED", updatedAt: { lt: new Date(now.getTime() - STALE_QUEUED_MS) } },
    ],
  };
}

/** Fails the runs that stopped moving and gives their credits back; returns how many. Safe to call often and from several places. */
export async function failStaleAnalyses(scope: { id?: string; userId?: string } = {}, now: Date = new Date()): Promise<number> {
  const where: Prisma.AnalysisWhereInput = { ...scope, ...staleWhere(now) };
  const rows = await prisma.analysis.findMany({ where, select: { id: true }, take: 100 });
  let failed = 0;
  for (const r of rows) {
    // the same conditions again, so a run that just moved is left alone and a credit is never returned twice
    const res = await prisma.analysis.updateMany({
      where: { id: r.id, ...staleWhere(now) },
      data: { status: "FAILED", error: INTERRUPTED_MESSAGE, currentStep: "failed" },
    });
    if (res.count === 0) continue;
    await refundAnalysis(r.id);
    failed++;
  }
  return failed;
}
