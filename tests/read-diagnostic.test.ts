import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { canConnect, loadEnv, uid } from "./helpers/db";

/** What each read of a lot page answered is for the owner: an admin sees it, a customer and a shared link never do. Needs a database. */
const dbUp = await canConnect();
loadEnv();

describe.skipIf(!dbUp)("the owner's view of why a link could not be read", () => {
  const user = uid("diag");
  const share = uid("diag-share-0123456789");
  let id = "";
  let prisma: typeof import("@/lib/db/prisma").prisma;

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/prisma"));
    await prisma.user.create({ data: { id: user, email: `${user}@example.test`, settings: { create: {} } } });
    const a = await prisma.analysis.create({
      data: {
        userId: user,
        inputType: "URL",
        inputValue: "https://www.copart.com/lot/63208946",
        status: "RUNNING",
        currentStep: "NEEDS_INPUT",
        shareToken: share,
        error: "Copart didn't return the listing to our page reader.",
        settingsSnapshot: {},
        inputPayload: {
          parsed: { type: "URL", source: "COPART", lotNumber: "63208946", url: "https://www.copart.com/lot/63208946", vin: null },
          text: null,
          manual: null,
          photos: [],
          extension: null,
          hints: { year: 2016, make: "BMW" },
          readDiagnostic: "reader: Error: ScrapingBee returned HTTP 500: blocked | stealth read: a page of 2 kB with no lot details in it",
        },
      },
    });
    id = a.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: user } });
    await prisma.$disconnect();
  });

  it("is shown to an admin", async () => {
    const { getAnalysisView } = await import("@/lib/analysis/view");
    const view = await getAnalysisView(id, { userId: user, admin: true });
    expect(view?.readDiagnostic).toContain("ScrapingBee returned HTTP 500");
    expect(view?.inputPrefill).toMatchObject({ year: 2016, make: "BMW" });
  });

  it("is not shown to the person who owns the analysis unless they are an admin", async () => {
    const { getAnalysisView } = await import("@/lib/analysis/view");
    expect((await getAnalysisView(id, { userId: user }))?.readDiagnostic).toBeNull();
    expect((await getAnalysisView(id, { userId: user, admin: false }))?.readDiagnostic).toBeNull();
  });

  it("is never on a shared link", async () => {
    const { getAnalysisView } = await import("@/lib/analysis/view");
    expect((await getAnalysisView("", { shareToken: share }))?.readDiagnostic).toBeNull();
  });
});
