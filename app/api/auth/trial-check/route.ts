import { z } from "zod";

import { errorResponse, handleApiError, json, limited } from "@/lib/api";
import { normalizePhone, validateEmail } from "@/lib/auth/signup";
import { inUse } from "@/lib/auth/trial";

const Body = z.object({ email: z.string().max(254), phone: z.string().max(40) });

/**
 * Asked by the sign-up form before it creates the account: is this phone number, or this email address, already registered?
 * One account per phone number and per inbox (Gmail dots and "+tags" don't make a new inbox). Answers yes or no for each and
 * nothing more, and is limited per IP address, so it can't be used to look up other people's numbers in bulk. The server checks
 * again when the account is made (lib/auth/session.ts), so a caller who skips this gets an account without the free reports.
 */
export async function POST(req: Request) {
  const blocked = await limited(req, "trial-check", 30, 3600);
  if (blocked) return blocked;
  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success || validateEmail(parsed.data.email) || !normalizePhone(parsed.data.phone))
      return errorResponse("Enter a valid email address and phone number.", 400);
    const found = await inUse(parsed.data.email.trim(), parsed.data.phone);
    return json({ phoneTaken: found.phone, emailTaken: found.email }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
