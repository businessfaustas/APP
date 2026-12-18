import { z } from "zod";

import { deleteAnalyses } from "@/lib/analysis/delete";
import { UserOverridesSchema } from "@/lib/analysis/overrides";
import { getAnalysisView } from "@/lib/analysis/view";
import { handleApiError, json, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const view = await getAnalysisView(id, { userId: user.id, admin: user.role === "ADMIN" });
  if (!view) return notFound();
  return json(view, { headers: { "cache-control": "no-store" } });
}

const PatchSchema = z.object({ userOverrides: UserOverridesSchema });

export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  try {
    const body = PatchSchema.parse(await req.json());
    const res = await prisma.analysis.updateMany({
      where: { id, userId: user.id },
      data: { userOverrides: body.userOverrides as unknown as Prisma.InputJsonValue },
    });
    if (res.count === 0) return notFound();
    return json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id } = await params;
  const res = await deleteAnalyses(user.id, [id]);
  if (res.deleted === 1) return json({ ok: true });
  // nothing deleted: either it is not theirs / not there, or it is still working
  const exists = await prisma.analysis.count({ where: { id, userId: user.id } });
  return exists === 0 ? notFound() : json({ error: "This report is still being made. Wait for it to finish, then delete it." }, { status: 409 });
}
