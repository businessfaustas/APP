import "server-only";

import { createHash } from "node:crypto";

import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { profileFromMetadata } from "@/lib/auth/signup";
import { claimFreeTrial } from "@/lib/auth/trial";
import { ensureMonthlyCredits } from "@/lib/billing/credits";
import { PLANS } from "@/lib/billing/plans";
import { DEMO_COOKIE, DEMO_USER } from "@/lib/config/demo";
import { env, features } from "@/lib/config/env";
import { legalConfig } from "@/lib/config/legal";
import { prisma } from "@/lib/db/prisma";
import { waitlistOn } from "@/lib/waitlist";

/** The free reports a new account gets (once per phone number and email address). */
const FREE_TRIAL_CREDITS = PLANS.FREE.monthlyCredits;

/**
 * Confirmed 18+ and accepted the current Terms. The shared demo account is exempt: it collects
 * nothing personal, and nobody signs up through it.
 */
export function hasConsented(user: { id: string; ageConfirmedAt: Date | null; termsAcceptedAt: Date | null; termsVersion: string | null }): boolean {
  if (user.id === DEMO_USER.id) return true;
  return Boolean(user.ageConfirmedAt && user.termsAcceptedAt && user.termsVersion === legalConfig().termsVersion);
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  plan: "FREE" | "PRO" | "BUSINESS";
  creditsRemaining: number;
  isDemo: boolean;
  /** Whether the account has the free reports (see lib/auth/trial.ts). */
  trialStatus: "GRANTED" | "NEEDS_PHONE" | "USED";
  /** Confirmed they are 18+ and accepted the current Terms and Privacy Policy (the demo account is exempt). */
  consented: boolean;
}

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          for (const c of toSet) store.set(c.name, c.value, c.options);
        } catch {
          // called from a Server Component — the proxy refreshes the session instead
        }
      },
    },
  });
}

function isAdminEmail(email: string): boolean {
  return (env().ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

/**
 * Creates the app user (with default settings) on first sign-in. For someone who already exists it only fills in
 * what is still empty (a name or phone given at sign-up), never overwrites what they have since changed.
 * Returns false when there is no account and none may be made (the waitlist is on).
 */
export async function ensureUser(
  id: string,
  email: string,
  name: string | null,
  role?: "USER" | "ADMIN",
  phone?: string | null,
  country?: string | null,
): Promise<boolean> {
  const existing = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, name: true, phone: true, country: true } });
  if (existing) {
    const data: { role?: "ADMIN"; name?: string; phone?: string; country?: string } = {};
    if (role === "ADMIN" && existing.role !== "ADMIN") data.role = "ADMIN";
    if (name && !existing.name) data.name = name;
    if (phone && !existing.phone) data.phone = phone;
    if (country && !existing.country) data.country = country;
    if (Object.keys(data).length) await prisma.user.update({ where: { id }, data });
    return true;
  }
  const demo = id === DEMO_USER.id;
  // While the waitlist is on there are no new accounts. The demo account and the admins are let through.
  if (!demo && role !== "ADMIN" && !isAdminEmail(email) && (await waitlistOn())) return false;
  // The free reports go to one account per phone number and email address (lib/auth/trial.ts). No phone number yet (Google
  // sign-in) means none yet: they get them when they add one (POST /api/account/phone).
  const trial: "GRANTED" | "NEEDS_PHONE" | "USED" = demo ? "GRANTED" : phone ? await claimFreeTrial(id, email, phone) : "NEEDS_PHONE";
  const credits = demo ? 500 : trial === "GRANTED" ? FREE_TRIAL_CREDITS : 0;
  try {
    await prisma.user.create({
      data: {
        id,
        email,
        name,
        phone: phone ?? null,
        country: country ?? null,
        role: role ?? "USER",
        creditsRemaining: credits,
        trialStatus: trial,
        plan: demo ? "PRO" : "FREE",
        creditsResetAt: new Date(),
        settings: { create: {} },
        ...(credits > 0 ? { ledger: { create: { delta: credits, reason: "SIGNUP" } } } : {}),
      },
    });
  } catch (err) {
    // Two requests can race to create the same new user (for example the page and an API call
    // fired together right after signing in). The loser finds the row the winner made.
    if ((err as { code?: string }).code === "P2002") return true;
    throw err;
  }
  return true;
}

async function loadSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  let identity: { id: string; email: string; name: string | null; isDemo: boolean } | null = null;

  if (features.demoMode() && store.get(DEMO_COOKIE)?.value === "1") {
    identity = { id: DEMO_USER.id, email: DEMO_USER.email, name: DEMO_USER.name, isDemo: true };
    await ensureUser(DEMO_USER.id, DEMO_USER.email, DEMO_USER.name, "ADMIN");
  } else if (features.supabaseAuth()) {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (data.user?.email) {
      const { name, phone, country } = profileFromMetadata(data.user.user_metadata);
      identity = { id: data.user.id, email: data.user.email, name, isDemo: false };
      const account = await ensureUser(data.user.id, data.user.email, name, isAdminEmail(data.user.email) ? "ADMIN" : undefined, phone, country);
      if (!account) return null;
    }
  }
  if (!identity) return null;

  await ensureMonthlyCredits(identity.id);
  const user = await prisma.user.findUnique({ where: { id: identity.id } });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    // The shared demo account is an admin only in development: on a public deployment
    // every visitor shares it, so it must never reach the admin pages there. The one exception is
    // CI testing a production build (E2E_DEMO_ADMIN=1), which can never apply on Vercel because
    // Vercel always sets VERCEL_ENV.
    role: identity.isDemo && process.env.NODE_ENV === "production" && !(process.env.E2E_DEMO_ADMIN === "1" && !process.env.VERCEL_ENV) ? "USER" : user.role,
    plan: user.plan,
    creditsRemaining: user.creditsRemaining,
    isDemo: identity.isDemo,
    trialStatus: user.trialStatus,
    consented: hasConsented(user),
  };
}

/** Current user for this request (memoized per request). */
export const getSessionUser = cache(loadSessionUser);

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const h = await headers();
    const path = h.get("x-pathname") ?? "/app";
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  if (!user.consented) {
    // Age gate: nobody reaches the app until they confirm they are 18+ and accept the Terms.
    const h = await headers();
    redirect(`/welcome?next=${encodeURIComponent(h.get("x-pathname") ?? "/app")}`);
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/app");
  return user;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Browser-extension auth: `Authorization: Bearer <token>`. */
export async function userFromBearer(authorization: string | null): Promise<SessionUser | null> {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token || token.length < 20) return null;
  const user = await prisma.user.findUnique({ where: { apiTokenHash: hashToken(token) } });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    plan: user.plan,
    creditsRemaining: user.creditsRemaining,
    isDemo: false,
    trialStatus: user.trialStatus,
    consented: hasConsented(user),
  };
}
