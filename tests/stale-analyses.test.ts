import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/**
 * A run that the server cuts off never reports back. Without a clean-up it showed "Running" for ever and kept the credit:
 * one analysis sat on it for forty minutes. Needs a database (skipped when none is reachable).
 */
const dbUp = await canConnect();
loadEnv();

const MIN = 60_000;
const ago = (min: number) => new Date(Date.now() - min * MIN);

describe.skipIf(!dbUp)("analyses that stopped moving", () => {
  const A = uid("stale-a");
  const B = uid("stale-b");
  let prisma: typeof import("@/lib/db/prisma").prisma;
  let stale: typeof import("@/lib/analysis/stale");

  async function make(over: { userId?: string; status: "QUEUED" | "RUNNING" | "COMPLETED"; step?: string | null; quietMin: number }) {
    const userId = over.userId ?? A;
    const a = await prisma.analysis.create({
      data: {
        userId,
        inputType: "TEXT",
        inputValue: "2022 BMW M3",
        settingsSnapshot: {},
        status: over.status,
        currentStep: over.step === undefined ? "repair-estimate" : over.step,
        progress: 65,
      },
    });
    await prisma.creditLedger.create({ data: { userId, delta: -1, reason: "ANALYSIS", analysisId: a.id } });
    await prisma.user.update({ where: { id: userId }, data: { creditsRemaining: { decrement: 1 } } });
    // the clock the clean-up reads: set by hand, as a run that went quiet that long ago would have it
    await prisma.analysis.update({ where: { id: a.id }, data: { updatedAt: ago(over.quietMin) } });
    return a.id;
  }
  const row = (id: string) => prisma.analysis.findUniqueOrThrow({ where: { id } });
  const credits = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).creditsRemaining;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    stale = await import("@/lib/analysis/stale");
    for (const id of [A, B]) await prisma.user.create({ data: { id, email: `${id}@example.test`, creditsRemaining: 10, settings: { create: {} } } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } });
  });

  it("fails a run with no sign of life and returns its credit, once", async () => {
    const before = await credits(A);
    const id = await make({ status: "RUNNING", quietMin: 40 });
    expect(await credits(A)).toBe(before - 1);

    expect(await stale.failStaleAnalyses({ userId: A })).toBe(1);
    const a = await row(id);
    expect(a.status).toBe("FAILED");
    expect(a.error).toBe(stale.INTERRUPTED_MESSAGE);
    expect(await credits(A)).toBe(before);

    expect(await stale.failStaleAnalyses({ userId: A })).toBe(0); // asked again (every poll asks): no second refund
    expect(await credits(A)).toBe(before);
  });

  it("leaves a run that is still moving alone", async () => {
    const id = await make({ status: "RUNNING", quietMin: 3 });
    expect(await stale.failStaleAnalyses({ userId: A })).toBe(0);
    expect((await row(id)).status).toBe("RUNNING");
  });

  it("leaves one that waits for the user's details alone, however long it takes", async () => {
    const id = await make({ status: "RUNNING", step: "NEEDS_INPUT", quietMin: 600 });
    expect(await stale.failStaleAnalyses({ userId: A })).toBe(0);
    expect((await row(id)).status).toBe("RUNNING");
  });

  it("lets a queued run wait longer than a running one", async () => {
    const waiting = await make({ status: "QUEUED", step: "QUEUED", quietMin: 20 });
    const lost = await make({ status: "QUEUED", step: "QUEUED", quietMin: 45 });
    await stale.failStaleAnalyses({ userId: A });
    expect((await row(waiting)).status).toBe("QUEUED");
    expect((await row(lost)).status).toBe("FAILED");
  });

  it("never touches a finished analysis or another person's run when scoped", async () => {
    const done = await make({ status: "COMPLETED", step: "done", quietMin: 500 });
    const theirs = await make({ userId: B, status: "RUNNING", quietMin: 40 });
    await stale.failStaleAnalyses({ userId: A });
    expect((await row(done)).status).toBe("COMPLETED");
    expect((await row(theirs)).status).toBe("RUNNING");
    await stale.failStaleAnalyses({}); // the nightly sweep covers everyone
    expect((await row(theirs)).status).toBe("FAILED");
  });

  it("shows a dead run as failed to the person looking at it (the page and the status poll)", async () => {
    const { getAnalysisView } = await import("@/lib/analysis/view");
    const id = await make({ status: "RUNNING", quietMin: 40 });
    const view = await getAnalysisView(id, { userId: A });
    expect(view?.status).toBe("FAILED");
    expect(view?.error).toBe(stale.INTERRUPTED_MESSAGE);
  });

  it("does not let a run that was failed meanwhile carry on", async () => {
    const { runAnalysis, inlineRunner } = await import("@/lib/pipeline/analysisRun");
    const id = await make({ status: "RUNNING", quietMin: 40 });
    await stale.failStaleAnalyses({ userId: A });
    const credit = await credits(A);
    await runAnalysis(id, inlineRunner); // a late worker picks it up
    expect((await row(id)).status).toBe("FAILED");
    expect(await credits(A)).toBe(credit);
  });
});

describe("the interrupted message", () => {
  it("is translated for Lithuanian users", async () => {
    const { INTERRUPTED_MESSAGE } = await import("@/lib/analysis/stale");
    const { trText } = await import("@/lib/i18n/generated");
    const { createTranslator } = await import("@/lib/i18n/translate");
    const { getMessages } = await import("@/lib/i18n/messages");
    const lt = createTranslator("lt", getMessages("lt"), getMessages("en"));
    expect(trText(lt, INTERRUPTED_MESSAGE)).toBe("Analizė buvo nutraukta, nespėjusi baigtis.");
  });
});
