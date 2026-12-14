import { createHash } from "node:crypto";

import { json, limited, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { findListingPhoto } from "@/lib/providers/market/listingPhoto";
import { log } from "@/lib/observability/log";
import { cacheGet, cacheSet, TTL } from "@/lib/pipeline/cache";

export const runtime = "nodejs";
export const maxDuration = 20;

type Ctx = { params: Promise<{ id: string }> };

/** The links of the ads this report shows (the dealer ads it is priced from, and the researched ads of the export country). */
function adLinks(a: { market: unknown; destinationMarket: unknown }): Set<string> {
  const out = new Set<string>();
  const comps = (a.market as { comps?: { url?: string | null }[] } | null)?.comps ?? [];
  const listings = (a.destinationMarket as { listings?: { url?: string | null }[] } | null)?.listings ?? [];
  for (const x of [...comps, ...listings]) if (x?.url) out.add(x.url);
  return out;
}

/**
 * The picture of one ad of this report: read from the ad's own page (og:image) when the report card is shown, not while the analysis
 * runs, so a slow or unwilling site never holds an analysis up and a page that was blocked earlier gets another chance.
 * Only a link that belongs to the caller's own report is read, so this cannot be used to make the server fetch other addresses.
 */
export async function GET(req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const url = new URL(req.url).searchParams.get("u") ?? "";
  const a = await prisma.analysis.findFirst({ where: { id, userId: user.id }, select: { market: true, destinationMarket: true } });
  if (!a || !adLinks(a).has(url)) return notFound();
  const slow = await limited(req, "ad-photo", 120, 3600, user.id);
  if (slow) return slow;

  const key = `adphoto:v1:${createHash("sha256").update(url).digest("hex")}`;
  const hit = await cacheGet<{ photo: string | null }>(key);
  let photo: string | null;
  if (hit) photo = hit.photo;
  else {
    // The page is read directly first; one the site turned away is read once more through the paid page reader (when set up and
    // within today's cap). Together this stays inside the route's 20 seconds.
    const found = await findListingPhoto(url, { anyHost: true, timeoutMs: 5000, totalMs: 7000, reader: true, readerTimeoutMs: 11_000 });
    photo = found.photo;
    // a page that gave no picture is asked again after a few hours (a block, a slow answer), not for ever; a miss only because today's
    // reader cap was used up is asked again soon
    await cacheSet(key, { photo }, photo ? TTL.days(7) : found.why === "reader-capped" ? TTL.hours(0.5) : TTL.hours(3));
    log.info(photo ? "ad-photo.found" : "ad-photo.miss", { host: new URL(url).hostname, via: found.via, why: found.why });
  }
  return json({ photo }, { headers: { "cache-control": "private, max-age=600" } });
}
