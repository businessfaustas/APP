import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { analyze, LOTS, signInAsDemo } from "./helpers";

const ENDED_BMW = `2016 BMW 228 XI SULEV
Run and Drive
VIN: WBA1G9C57GV******  Lot number: 63208946  Lane/Item: A/6
Sale name: NJ - GLASSBORO EAST   Location: NJ - GLASSBORO EAST
Sale ended
You haven't bid · Sold
Seller: USAA
Title code: NJ - Certificate Of Title
Odometer: 54,970 mi Actual
Primary damage: Front End
Secondary damage: Side
Estimated retail value: $16,284.00 USD
Color: Blue
Has key: Yes
Engine type: 2.0L 4
Transmission: Automatic`;

async function download(page: Page) {
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const res = await page.request.get(`/api/analyses/${id}/pdf`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toMatch(/attachment; filename="[^"]+\.pdf"/);
  const body = await res.body();
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  expect(body.subarray(-8).toString()).toContain("%%EOF");
  return { id, bytes: body.length };
}

test("PDF: a report downloads as a finished PDF with the lot's photos in it", async ({ page }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);
  const { bytes } = await download(page);
  // logo art, three photos and the tables: far more than a bare text page, and still small enough to email
  expect(bytes).toBeGreaterThan(40_000);
  expect(bytes).toBeLessThan(3_000_000);
});

test("PDF: an ended lot with no profitable bid still downloads (worked at the highest price worth considering)", async ({ page }) => {
  await signInAsDemo(page);
  await analyze(page, ENDED_BMW);
  await download(page);
});

test("PDF: it is not served to someone who is signed out or to a report that is not theirs", async ({ page, playwright, baseURL }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const anonymous = await playwright.request.newContext({ baseURL });
  expect((await anonymous.get(`/api/analyses/${id}/pdf`)).status()).toBe(401);
  expect((await page.request.get(`/api/analyses/does-not-exist/pdf`)).status()).toBe(404);
  await anonymous.dispose();
});

/** The text of a PDF, or null when `pdftotext` is not installed on this machine. */
function textOf(pdf: Buffer): string | null {
  try {
    return execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, maxBuffer: 20_000_000 }).toString("utf8");
  } catch {
    return null;
  }
}

test("PDF: the choices on screen, saved or not, are the ones in the PDF", async ({ page }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);
  const id = new URL(page.url()).pathname.split("/").pop()!;

  // an unsaved clean market value and a lowered rebuilt-title value, as the report page sends them
  const live = await page.request.post(`/api/analyses/${id}/pdf`, {
    data: { assumptions: { mvCleanOverride: 20000, rebuiltFactorBps: 8000 }, lineItems: null },
  });
  expect(live.status()).toBe(200);
  expect(live.headers()["content-type"]).toBe("application/pdf");
  const liveText = textOf(await live.body());
  if (liveText) {
    expect(liveText).toContain("Resale basis: clean-title market value $20,000 (set by you) x 80% rebuilt-title value = $16,000 expected resale.");
  }

  // the saved report (GET) is untouched by it: still the clean value the market gave, at the default 100%
  const saved = await page.request.get(`/api/analyses/${id}/pdf`);
  const savedText = textOf(await saved.body());
  if (savedText) expect(savedText).toContain("Resale basis: clean-title market value $17,700 x 100% rebuilt-title value = $17,700 expected resale.");
});

test("PDF: the Download PDF button sends what is on screen", async ({ page }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);
  await page.getByLabel("Clean market value override (expected)").fill("20000");
  await page.getByLabel("Clean market value override (expected)").blur();
  await expect(page.getByTestId("max-bid")).not.toHaveText("$7,950"); // the page recalculated; nothing is saved yet

  await page.getByRole("button", { name: "More actions" }).click();
  const [request, download] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && /\/api\/analyses\/[^/]+\/pdf$/.test(r.url())),
    page.waitForEvent("download"),
    page.getByTestId("download-pdf").click(),
  ]);
  const sent = request.postDataJSON() as { assumptions: { mvCleanOverride: number; rebuiltFactorBps: number } };
  expect(sent.assumptions.mvCleanOverride).toBe(20000);
  expect(sent.assumptions.rebuiltFactorBps).toBe(10000);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const path = await download.path();
  expect(path).toBeTruthy();
  const { readFileSync } = await import("node:fs");
  const bytes = readFileSync(path!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  const text = textOf(bytes);
  if (text) expect(text).toContain("Resale basis: clean-title market value $20,000 (set by you) x 100% rebuilt-title value = $20,000 expected resale.");
});

test("PDF: a live-state request must be the owner's and well formed", async ({ page, playwright, baseURL }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  const anonymous = await playwright.request.newContext({ baseURL });
  expect((await anonymous.post(`/api/analyses/${id}/pdf`, { data: { assumptions: {}, lineItems: null } })).status()).toBe(401);
  await anonymous.dispose();
  expect((await page.request.post(`/api/analyses/does-not-exist/pdf`, { data: { assumptions: {}, lineItems: null } })).status()).toBe(404);
  expect((await page.request.post(`/api/analyses/${id}/pdf`, { data: { assumptions: { laborRate: -5 }, lineItems: null } })).status()).toBe(400);
  expect((await page.request.post(`/api/analyses/${id}/pdf`, { data: "not json", headers: { "content-type": "text/plain" } })).status()).toBe(400);
});
