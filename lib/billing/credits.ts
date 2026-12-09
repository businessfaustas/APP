import "server-only";

import { prisma } from "@/lib/db/prisma";

import { PLANS, RATE_LIMITS, type PlanId } from "./plans";

export class CreditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreditError";
  }
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitError";
  }
}

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/** The part of a balance that belongs to the plan: what is left once the credits bought in packs are set aside. */
export function planPart(balance: { creditsRemaining: number; packCredits: number }): number {
  return Math.max(0, balance.creditsRemaining - balance.packCredits);
}

/**
 * Lazily tops the plan's credits up to the allowance once a month. Credits bought in packs are not part of that: they are
 * kept apart (packCredits), never lowered and never counted toward the allowance, so buying a pack never costs a monthly grant.
 * Compare-and-set on the reset date, so two requests arriving together can't both grant it.
 */
export async function ensureMonthlyCredits(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { plan: true, creditsRemaining: true, packCredits: true, creditsResetAt: true, trialStatus: true },
  });
  if (!user) return;
  const due = !user.creditsResetAt || Date.now() - user.creditsResetAt.getTime() > MONTH_MS;
  if (!due) return;
  // An account whose free reports were withheld (another account already used its phone number or email, or it has no phone number
  // yet) gets no free top-up either: the monthly refill of the Free plan is the same free trial, month after month.
  const withheld = user.plan === "FREE" && user.trialStatus !== "GRANTED";
  const allowance = withheld ? 0 : PLANS[user.plan as PlanId].monthlyCredits;
  const grant = Math.max(0, allowance - planPart(user));
  const claimed = await prisma.user.updateMany({
    where: { id: userId, creditsResetAt: user.creditsResetAt },
    data: { creditsRemaining: { increment: grant }, creditsResetAt: new Date() },
  });
  if (claimed.count === 0) return; // another request already did the reset
  await prisma.creditLedger.create({ data: { userId, delta: grant, reason: "MONTHLY_RESET" } });
}

/** Throws RateLimitError when the user exceeded the hourly analysis limit; records the hit otherwise. */
export async function checkRateLimit(userId: string, count = 1): Promise<void> {
  const key = `analysis:${userId}`;
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const hits = await prisma.rateLimitHit.count({ where: { key, createdAt: { gte: since } } });
  if (hits + count > RATE_LIMITS.analysesPerHour) {
    throw new RateLimitError(`Limit reached: ${RATE_LIMITS.analysesPerHour} analyses per hour. Try again later.`);
  }
  await prisma.rateLimitHit.createMany({ data: Array.from({ length: count }, () => ({ key })) });
}

/**
 * Charges one credit for a new analysis. Re-analyzing the same input within 24 h is free
 * (the pipeline reuses cached steps). Returns whether a credit was charged.
 */
export async function chargeForAnalysis(userId: string, analysisId: string, inputValue: string): Promise<boolean> {
  const recent = await prisma.analysis.findFirst({
    where: { userId, inputValue, status: "COMPLETED", createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, id: { not: analysisId } },
    select: { id: true },
  });
  if (recent) {
    await prisma.creditLedger.create({ data: { userId, delta: 0, reason: "ANALYSIS_CACHED", analysisId } });
    return false;
  }
  // One atomic statement: take a credit from the plan part first, and only when that is empty from the pack credits.
  // (In SQL every right-hand side sees the old row, so the new pack count is capped by the new total.)
  const updated =
    await prisma.$executeRaw`UPDATE "User" SET "creditsRemaining" = "creditsRemaining" - 1, "packCredits" = LEAST("packCredits", "creditsRemaining" - 1) WHERE "id" = ${userId} AND "creditsRemaining" > 0`;
  if (updated === 0) throw new CreditError("You're out of credits. Upgrade your plan or buy a credit pack.");
  await prisma.creditLedger.create({ data: { userId, delta: -1, reason: "ANALYSIS", analysisId } });
  return true;
}

export async function refundAnalysis(analysisId: string): Promise<void> {
  const charge = await prisma.creditLedger.findFirst({ where: { analysisId, reason: "ANALYSIS" } });
  const refunded = await prisma.creditLedger.findFirst({ where: { analysisId, reason: "REFUND" } });
  if (!charge || refunded) return;
  await prisma.$transaction([
    prisma.user.update({ where: { id: charge.userId }, data: { creditsRemaining: { increment: 1 } } }),
    prisma.creditLedger.create({ data: { userId: charge.userId, delta: 1, reason: "REFUND", analysisId } }),
  ]);
}
