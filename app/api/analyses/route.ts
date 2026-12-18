import { z } from "zod";

import { createAnalysis } from "@/lib/analysis/create";
import { deleteAnalyses } from "@/lib/analysis/delete";
import { handleApiError, json, unauthorized, consentRequired } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getLocale } from "@/lib/i18n/server";
import { ManualListingSchema } from "@/lib/pipeline/types";

/** The analysis runs after the response is sent, inside this route's time limit, so it gets the longest one the plan allows. */
export const maxDuration = 300;

const CreateSchema = z.object({
  input: z.string().max(60_000).default(""),
  mode: z.enum(["auto", "MANUAL"]).default("auto"),
  manual: ManualListingSchema.nullish(),
  photos: z.array(z.string().max(300)).max(40).default([]),
  url: z.string().url().max(2000).nullish(),
  /** Where the buyer sells the car (ISO code, "US" for the American market); left out, the saved settings decide. */
  marketCountry: z.string().length(2).nullish(),
});

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!user.consented) return consentRequired();
  try {
    const body = CreateSchema.parse(await req.json());
    const { id } = await createAnalysis(user, {
      input: body.input,
      mode: body.mode,
      manual: body.manual ?? null,
      photos: body.photos,
      url: body.url ?? null,
      marketCountry: body.marketCountry ?? null,
      locale: await getLocale(),
    });
    return json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const url = new URL(req.url);
  const take = Math.min(50, Number(url.searchParams.get("limit") ?? 20) || 20);
  const rows = await prisma.analysis.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, status: true, verdict: true, maxBid: true, dealScore: true, createdAt: true, listingSnapshot: true, inputValue: true, progress: true },
  });
  return json({ analyses: rows });
}

const DeleteSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(100) });

/** Removes several of the caller's reports at once (the History page's "Delete selected"). Reports that are still being made are skipped. */
export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  try {
    const { ids } = DeleteSchema.parse(await req.json());
    return json(await deleteAnalyses(user.id, ids));
  } catch (err) {
    return handleApiError(err);
  }
}
