import "server-only";

import { normalizePhone } from "@/lib/auth/signup";
import { trialHashes } from "@/lib/auth/trialHash";
import { prisma } from "@/lib/db/prisma";

/**
 * One free trial per person. The free reports go to the first account that uses a phone number and an email address, and never
 * again to either of them, whatever new account or deleted account they come back with. A claim is a keyed hash of the phone
 * number (E.164) or of the email with dots and "+tags" removed (see `canonicalEmail`); there is no foreign key to User, so the
 * claim survives deleting the account.
 *
 * What this stops: signing up again with the same number, or with the same inbox written another way (Gmail dots, "+2").
 * What it can't stop alone: a made-up number. Without a text-message check the number is only as good as what was typed; proving
 * the person holds the phone needs an SMS code (see DECISIONS.md, "One free trial per person").
 */

export type TrialOutcome = "GRANTED" | "USED";

/**
 * Claims the phone number and the email address for this account and says whether it gets the free reports: GRANTED when both
 * are new (or already this account's), USED when either one was claimed by another account, which may since have been deleted.
 * Safe to call again, and safe against two sign-ups racing (the unique index lets one of them win).
 */
export async function claimFreeTrial(userId: string, email: string, phone: string): Promise<TrialOutcome> {
  const h = trialHashes(email, phone);
  if (!h.phone || !h.email) return "USED";
  const wanted = [
    { kind: "PHONE" as const, hash: h.phone },
    { kind: "EMAIL" as const, hash: h.email },
  ];
  await prisma.trialClaim.createMany({ data: wanted.map((w) => ({ ...w, userId })), skipDuplicates: true });
  const held = await prisma.trialClaim.findMany({ where: { OR: wanted } });
  return held.length === wanted.length && held.every((c) => c.userId === userId) ? "GRANTED" : "USED";
}

/**
 * Before a sign-up: is this phone number, or this inbox, already registered to an account that still exists? (A number whose
 * account was deleted may sign up again, but without free reports: `claimFreeTrial` says so.) Answers yes or no and nothing more.
 */
export async function inUse(email: string, phone: string): Promise<{ phone: boolean; email: boolean }> {
  const e164 = normalizePhone(phone);
  const h = trialHashes(email, phone);
  const alive = async (kind: "PHONE" | "EMAIL", hash: string | null): Promise<boolean> => {
    if (!hash) return false;
    const claim = await prisma.trialClaim.findUnique({ where: { kind_hash: { kind, hash } }, select: { userId: true } });
    return claim ? (await prisma.user.count({ where: { id: claim.userId } })) > 0 : false;
  };
  const [phoneClaim, emailClaim, samePhone] = await Promise.all([
    alive("PHONE", h.phone),
    alive("EMAIL", h.email),
    // Accounts from before the claims existed have the number on their row but no claim yet.
    e164 ? prisma.user.count({ where: { phone: e164 } }) : Promise.resolve(0),
  ]);
  return { phone: phoneClaim || samePhone > 0, email: emailClaim };
}
