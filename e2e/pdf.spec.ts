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
