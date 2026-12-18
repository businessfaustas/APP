import "server-only";

import { refundAnalysis } from "@/lib/billing/credits";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * What the owner may remove: a finished report, a failed one, or one waiting for their details (nothing is working on it). A run that is
 * busy right now stays: deleting it would hand back its credit while the work, and its cost, carries on.
 */
function removable(userId: string, ids: string[]): Prisma.AnalysisWhereInput {
  return { userId, id: { in: ids }, OR: [{ status: { in: ["COMPLETED", "FAILED"] } }, { currentStep: "NEEDS_INPUT" }] };
}

/**
 * Deletes the owner's reports. One that never produced a report (failed, or waiting for details) gets its credit back, once; a finished
 * report keeps what it cost. The watchlist keeps its lot but loses the link to the report, and the deal journal keeps its entries. A shared
 * link to a deleted report stops working.
 */
export async function deleteAnalyses(userId: string, ids: string[]): Promise<{ deleted: number; skipped: number }> {
  const unique = [...new Set(ids)];
  const eligible = await prisma.analysis.findMany({ where: removable(userId, unique), select: { id: true, status: true } });
  if (eligible.length === 0) return { deleted: 0, skipped: unique.length };

  const eligibleIds = eligible.map((a) => a.id);
  // the same condition again: a run that began working in between is left alone
  await prisma.analysis.deleteMany({ where: removable(userId, eligibleIds) });
  const stillThere = new Set((await prisma.analysis.findMany({ where: { id: { in: eligibleIds } }, select: { id: true } })).map((a) => a.id));
  const gone = eligible.filter((a) => !stillThere.has(a.id));

  for (const a of gone) if (a.status !== "COMPLETED") await refundAnalysis(a.id);
  if (gone.length > 0) {
    await prisma.watchlistItem.updateMany({ where: { userId, analysisId: { in: gone.map((a) => a.id) } }, data: { analysisId: null } });
  }
  return { deleted: gone.length, skipped: unique.length - gone.length };
}
