import { z } from "zod";

import { consentRequired, errorResponse, handleApiError, json, limited, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { normalizePhone } from "@/lib/auth/signup";
import { claimFreeTrial, inUse } from "@/lib/auth/trial";
import { PLANS } from "@/lib/billing/plans";
import { prisma } from "@/lib/db/prisma";

const Body = z.object({ phone: z.string().max(40) });

/**
 * For an account that signed up without a phone number (Google sign-in): adds it, and with it the free reports, once. The number
 * has to be new: one account per phone number. If it (or the email address) already had its free reports on another account,
 * possibly a deleted one, the number is kept but the account gets none.
 */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!user.consented) return consentRequired();
  if (user.isDemo) return errorResponse("The demo account can't add a phone number.", 400);
  const blocked = await limited(req, "account-phone", 10, 3600, user.id);
  if (blocked) return blocked;
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    const phone = parsed.success ? normalizePhone(parsed.data.phone) : null;
    if (!phone) return errorResponse("Enter your phone number with the country code, e.g. +370 600 12345.", 400);
    if (user.trialStatus !== "NEEDS_PHONE") return errorResponse("This account already has its phone number.", 409);
    if ((await inUse(user.email, phone)).phone) return errorResponse("This phone number is already registered to another account.", 409);

    const outcome = await claimFreeTrial(user.id, user.email, phone);
    const credits = outcome === "GRANTED" ? PLANS.FREE.monthlyCredits : 0;
    const done = await prisma.$transaction(async (tx) => {
      // Compare-and-set on the status, so two requests together can't both hand out the free reports.
      const claimed = await tx.user.updateMany({
        where: { id: user.id, trialStatus: "NEEDS_PHONE" },
        data: { phone, trialStatus: outcome, ...(credits > 0 ? { creditsRemaining: { increment: credits } } : {}) },
      });
      if (claimed.count === 0) return false;
      if (credits > 0) await tx.creditLedger.create({ data: { userId: user.id, delta: credits, reason: "SIGNUP" } });
      return true;
    });
    if (!done) return errorResponse("This account already has its phone number.", 409);
    return json({ ok: true, trialStatus: outcome, credits });
  } catch (err) {
    return handleApiError(err);
  }
}
