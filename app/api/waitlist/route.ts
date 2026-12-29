import { z } from "zod";

import { errorResponse, handleApiError, json, limited } from "@/lib/api";
import { validateEmail } from "@/lib/auth/signup";
import { prisma } from "@/lib/db/prisma";
import { LOCALES } from "@/lib/i18n/locales";

const Body = z.object({
  email: z.string().max(254),
  locale: z.enum(LOCALES).catch("en"),
  // a field people never see; only a form-filling robot writes in it
  website: z.string().max(200).optional(),
});

/**
 * Puts an address on the waitlist. The answer is the same whether it was there already or not, so the form can't be used to find
 * out who has signed up, and nothing is emailed, so it can't be used to send mail to other people.
 */
export async function POST(req: Request) {
  const blocked = await limited(req, "waitlist", 10, 3600);
  if (blocked) return blocked;
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success || validateEmail(parsed.data.email)) return errorResponse("Enter a valid email address.", 400);
    if (!parsed.data.website) {
      const email = parsed.data.email.trim().toLowerCase();
      await prisma.waitlistEntry.upsert({ where: { email }, create: { email, locale: parsed.data.locale }, update: {} });
    }
    return json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
