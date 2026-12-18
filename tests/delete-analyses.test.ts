import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/** Removing reports from History: only the owner's, never one that is being made right now, credits and links handled. Needs a database. */
const dbUp = await canConnect();
loadEnv();

describe.skipIf(!dbUp)("deleting reports", () => {
  const owner = uid("del-a");
  const other = uid("del-b");
  const listings: string[] = [];
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let deleteAnalyses: typeof import("@/lib/analysis/delete").deleteAnalyses;

  async function make(
    userId: string,
    over: { status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED"; step?: string | null; charged?: boolean; listingId?: string },
  ) {
    const a = await prisma.analysis.create({
      data: {
        userId,
        listingId: over.listingId,
        inputType: "TEXT",
        inputValue: "2016 BMW 228",
        settingsSnapshot: {},
        status: over.status,
        currentStep: over.step ?? null,
        shareToken: uid("tok-0123456789"),
      },
    });
    if (over.charged !== false) {
      await prisma.creditLedger.create({ data: { userId, delta: -1, reason: "ANALYSIS", analysisId: a.id } });
      await prisma.user.update({ where: { id: userId }, data: { creditsRemaining: { decrement: 1 } } });
    }
    return a.id;
  }
  const credits = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).creditsRemaining;
  const exists = async (id: string) => (await prisma.analysis.count({ where: { id } })) === 1;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    ({ deleteAnalyses } = await import("@/lib/analysis/delete"));
    for (const id of [owner, other]) await prisma.user.create({ data: { id, email: `${id}@example.test`, creditsRemaining: 20, settings: { create: {} } } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } });
    await prisma.listing.deleteMany({ where: { id: { in: listings } } });
    await prisma.$disconnect();
  });

  it("removes finished, failed and waiting-for-details reports, and leaves one that is being made", async () => {
    const done = await make(owner, { status: "COMPLETED", step: "done" });
    const failed = await make(owner, { status: "FAILED", step: "failed" });
    const waiting = await make(owner, { status: "RUNNING", step: "NEEDS_INPUT" });
    const busy = await make(owner, { status: "RUNNING", step: "repair-estimate" });
    const queued = await make(owner, { status: "QUEUED", step: null });

    const res = await deleteAnalyses(owner, [done, failed, waiting, busy, queued, done]);
    expect(res).toEqual({ deleted: 3, skipped: 2 });
    expect(await exists(done)).toBe(false);
    expect(await exists(failed)).toBe(false);
    expect(await exists(waiting)).toBe(false);
    expect(await exists(busy)).toBe(true);
    expect(await exists(queued)).toBe(true);
  });

  it("never touches someone else's report", async () => {
    const theirs = await make(other, { status: "COMPLETED", step: "done" });
    const res = await deleteAnalyses(owner, [theirs]);
    expect(res).toEqual({ deleted: 0, skipped: 1 });
    expect(await exists(theirs)).toBe(true);
  });

  it("gives the credit back for a report that never finished, once, and keeps the charge for a finished one", async () => {
    const waiting = await make(owner, { status: "RUNNING", step: "NEEDS_INPUT" });
    const done = await make(owner, { status: "COMPLETED", step: "done" });
    const before = await credits(owner);
    await deleteAnalyses(owner, [waiting, done]);
    expect(await credits(owner)).toBe(before + 1);
    // deleting again does nothing, so no second refund
    await deleteAnalyses(owner, [waiting, done]);
    expect(await credits(owner)).toBe(before + 1);
    expect(await prisma.creditLedger.count({ where: { analysisId: waiting, reason: "REFUND" } })).toBe(1);
    expect(await prisma.creditLedger.count({ where: { analysisId: done, reason: "REFUND" } })).toBe(0);
  });

  it("does not refund a failed report twice (the pipeline already did)", async () => {
    const failed = await make(owner, { status: "FAILED", step: "failed" });
    const { refundAnalysis } = await import("@/lib/billing/credits");
    await refundAnalysis(failed);
    const before = await credits(owner);
    await deleteAnalyses(owner, [failed]);
    expect(await credits(owner)).toBe(before);
  });

  it("keeps the watchlist lot and the journal entry, and drops only the link to the report", async () => {
    const listing = await prisma.listing.create({ data: { source: "COPART", lotNumber: uid("lot"), extractionMethod: "MANUAL" } });
    listings.push(listing.id);
    const a = await make(owner, { status: "COMPLETED", step: "done", listingId: listing.id });
    const watch = await prisma.watchlistItem.create({ data: { userId: owner, listingId: listing.id, analysisId: a } });
    const entry = await prisma.dealJournalEntry.create({ data: { userId: owner, analysisId: a, title: "BMW" } });

    expect((await deleteAnalyses(owner, [a])).deleted).toBe(1);
    expect((await prisma.watchlistItem.findUniqueOrThrow({ where: { id: watch.id } })).analysisId).toBeNull();
    expect((await prisma.dealJournalEntry.findUniqueOrThrow({ where: { id: entry.id } })).analysisId).toBeNull();
  });
});
