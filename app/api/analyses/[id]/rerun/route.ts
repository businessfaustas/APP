import { z } from "zod";

import { createAnalysis } from "@/lib/analysis/create";
import { isBuyPurpose } from "@/lib/analysis/purpose";
import { handleApiError, json, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getLocale } from "@/lib/i18n/server";
import { InputPayloadSchema } from "@/lib/pipeline/types";

/** The analysis runs after the response is sent, inside this route's time limit, so it gets the longest one the plan allows. */
export const maxDuration = 300;

const BodySchema = z.object({ marketCountry: z.string().length(2).nullish() });

/**
 * Starts a fresh analysis with the same input (re-fetches the listing, re-runs every step). The body may name the country the
 * buyer sells in ("US" or an ISO code): that is how a report is priced again for another market.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const a = await prisma.analysis.findFirst({ where: { id, userId: user.id } });
  if (!a) return notFound();
  try {
    const body = BodySchema.parse(await req.json().catch(() => ({})));
    const p = InputPayloadSchema.parse(a.inputPayload);
    if (a.listingId) await prisma.listing.update({ where: { id: a.listingId }, data: { fetchedAt: new Date(0) } }).catch(() => undefined);
    // the same car is priced for the same reason: a car kept for oneself stays a fair price, a typed margin stays that margin
    const before = (a.settingsSnapshot ?? {}) as { buyPurpose?: unknown; targetProfitBps?: unknown };
    const purpose = isBuyPurpose(before.buyPurpose) ? before.buyPurpose : null;
    const marginBps = purpose === "CUSTOM" && typeof before.targetProfitBps === "number" ? before.targetProfitBps : null;
    const input = p.text ?? p.parsed.url ?? p.parsed.vin ?? "";
    const { id: newId } = await createAnalysis(user, {
      input,
      mode: p.parsed.type === "EXTENSION" ? "EXTENSION" : p.parsed.type === "MANUAL" ? "MANUAL" : "auto",
      manual: p.manual,
      photos: p.photos,
      extension: p.extension,
      url: p.parsed.url,
      marketCountry: body.marketCountry ?? null,
      purpose,
      marginBps,
      locale: await getLocale(), // a re-run is how an older report gets its text in the language now selected
    });
    return json({ id: newId }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
