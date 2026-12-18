import { z } from "zod";

import { draftFromAnalysis } from "@/lib/analysis/journalDraft";
import { handleApiError, json, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

/** The deal-journal form for one of the caller's analysed auctions, filled with the report's forecast. */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  try {
    const analysisId = z.string().min(1).max(40).parse(new URL(req.url).searchParams.get("analysisId"));
    const a = await prisma.analysis.findFirst({
      where: { id: analysisId, userId: user.id },
      select: { id: true, inputValue: true, listingSnapshot: true, calc: true },
    });
    if (!a) return notFound();
    return json({ draft: draftFromAnalysis(a) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
