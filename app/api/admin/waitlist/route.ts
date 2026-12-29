import { z } from "zod";

import { errorResponse, handleApiError, json } from "@/lib/api";
import { adminFromRequest } from "@/lib/auth/admin";
import { prisma } from "@/lib/db/prisma";
import { WAITLIST_KEY } from "@/lib/waitlist";

const Switch = z.object({ on: z.boolean() });
const Remove = z.object({ id: z.string().min(1).max(64) });

/** A cell a spreadsheet will not run as a formula. */
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;

/** The whole list as a CSV file. */
export async function GET() {
  if (!(await adminFromRequest())) return errorResponse("Admins only.", 403);
  try {
    const rows = await prisma.waitlistEntry.findMany({ orderBy: { createdAt: "asc" } });
    const csv = ["email,language,joined", ...rows.map((r) => [cell(r.email), cell(r.locale), cell(r.createdAt.toISOString())].join(","))].join("\r\n");
    return new Response(`${csv}\r\n`, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="flagbid-waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Turns the waitlist on or off for the whole site. */
export async function POST(req: Request) {
  if (!(await adminFromRequest())) return errorResponse("Admins only.", 403);
  try {
    const value = Switch.parse(await req.json()).on ? "on" : "off";
    await prisma.siteSetting.upsert({ where: { key: WAITLIST_KEY }, create: { key: WAITLIST_KEY, value }, update: { value } });
    return json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

/** Removes one address (for example when its owner asks). */
export async function DELETE(req: Request) {
  if (!(await adminFromRequest())) return errorResponse("Admins only.", 403);
  try {
    await prisma.waitlistEntry.deleteMany({ where: { id: Remove.parse(await req.json()).id } });
    return json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
