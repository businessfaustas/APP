/**
 * The keyed hashes the free-trial guard stores (see trial.ts). Kept apart from the database code so the seed script can use it too.
 */
import { canonicalEmail, normalizePhone } from "@/lib/auth/signup";
import { fingerprint } from "@/lib/security/tokens";

/** The hashes for a phone number and an email address, or null for either one that isn't usable. */
export function trialHashes(email: string, phone: string | null | undefined) {
  const e164 = normalizePhone(phone ?? "");
  const mail = canonicalEmail(email);
  return {
    phone: e164 ? fingerprint("phone", e164) : null,
    email: mail ? fingerprint("email", mail) : null,
  };
}
