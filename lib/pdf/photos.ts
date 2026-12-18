import "server-only";

import sharp from "sharp";

import { bodyOf } from "@/lib/analysis/visual";
import { prisma } from "@/lib/db/prisma";
import { findDemoFixtureById } from "@/lib/demo/fixtures";
import { renderDemoPhoto } from "@/lib/demo/photoSvg";
import { getObject } from "@/lib/storage/photos";
import { paintOf } from "@/lib/vehicle/art";

/** Long edge of a photo in the PDF: sharp enough for a 3-up strip on paper, small enough that the file stays well under a megabyte. */
const EDGE = 900;
const PER_PHOTO_MS = 8_000;

async function bytesFor(url: string): Promise<Uint8Array | string | null> {
  const stored = /^\/api\/photos\/([\w-]+)$/.exec(url);
  if (stored) {
    const row = await prisma.listingPhoto.findUnique({ where: { id: stored[1]! }, select: { storagePath: true } });
    return row?.storagePath ? getObject(row.storagePath) : null;
  }
  // the illustrative photos of the demo lots are drawn on request (see app/demo-photos)
  const demo = /^\/demo-photos\/([\w-]+)\/(\d+)$/.exec(url);
  if (demo) {
    const fx = findDemoFixtureById(demo[1]!);
    const spec = fx?.photos[Number(demo[2]) - 1];
    if (!fx || !spec) return null;
    const listing = fx.listing(new Date());
    return renderDemoPhoto(spec, Number(demo[2]), { body: bodyOf(listing, fx.vehicle), paint: paintOf(listing.color) });
  }
  return null;
}

async function toJpeg(url: string): Promise<Buffer | null> {
  const raw = await bytesFor(url);
  if (!raw) return null;
  const input = typeof raw === "string" ? Buffer.from(raw) : Buffer.from(raw);
  return sharp(input, { failOn: "error" })
    .rotate()
    .resize({ width: EDGE, height: EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}

/**
 * The first few photos of the report's lot as JPEG bytes the PDF can embed. A photo that can't be read or takes too long is left out:
 * the report must never fail to download because a picture did.
 */
export async function loadPdfPhotos(photos: readonly { url: string }[], max = 3): Promise<Buffer[]> {
  const results = await Promise.allSettled(
    photos.slice(0, max + 3).map((p) => Promise.race([toJpeg(p.url), new Promise<null>((resolve) => setTimeout(() => resolve(null), PER_PHOTO_MS))])),
  );
  return results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : [])).slice(0, max);
}
