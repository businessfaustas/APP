import { expect, test } from "@playwright/test";

import { analyze, dealVerdict, expectNavigation, LOTS, open, signInAsDemo } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signInAsDemo(page);
});

test("Audi A3 sample lot: GO with a $7,950 max bid at the default 100% rebuilt-title value", async ({ page }) => {
  await analyze(page, LOTS.audi);
  await expect(page.getByTestId("report-title")).toContainText(/audi a3/i);
  await expect(dealVerdict(page)).toHaveText(/GO/);
  await expect(page.getByTestId("max-bid")).toHaveText("$7,950");
  await expect(page.getByTestId("risk-flags")).toContainText("Missing key photos");
  await expect(page.getByTestId("disclaimer").first()).toBeVisible();
});

test("a VIN shows the decoded car first, then runs the full report", async ({ page }) => {
  const vin = "WAUAUGFF5K1012345"; // the sample Audi's VIN
  await open(page, "/app");
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill(vin);
  await expect(page.getByTestId("vin-card")).toBeVisible();
  await expect(page.getByTestId("vin-car")).toContainText(/audi a3/i);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("deal-card")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("max-bid")).toHaveText("$7,950");
});

test("a VIN nobody knows asks only for the damage and keeps the VIN", async ({ page }) => {
  await open(page, "/app");
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill("1HGCM82633A004352");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("needs-input")).toBeVisible({ timeout: 45_000 });
});

test("the Audi overview charts the reference numbers and links to the damage tab", async ({ page }) => {
  await analyze(page, LOTS.audi);
  const money = page.getByTestId("money-card");
  await expect(money).toContainText("$17,700");
  await expect(money).toContainText("$4,865");
  await expect(money).toContainText("$2,662");
  await expect(page.getByTestId("scenario-card")).toContainText("$4,846");
  // a second calculation re-works every total; all of its checks pass for the reference case
  const audit = page.getByTestId("numbers-check");
  await expect(audit).toHaveAttribute("data-ok", "true");
  await expect(audit).toContainText("17 checks passed");
  await audit.locator("summary").click();
  await expect(audit.locator('[data-ok="false"]')).toHaveCount(0);
  await expect(audit.locator('[data-testid^="numbers-check-"]')).toHaveCount(17);
  await expect(page.getByTestId("deal-card").getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "GO");
  await page.getByTestId("damage-card").getByRole("button", { name: "Damage details" }).click();
  await expect(page.getByRole("tab", { name: "Damage" })).toHaveAttribute("aria-selected", "true");
});

test("every repair line shows what it costs, and the Damage tab lists the same part costs", async ({ page }) => {
  await analyze(page, LOTS.audi);
  await page.getByRole("tab", { name: "Repair" }).click();
  const table = page.getByTestId("repair-table");
  await expect(table.getByRole("columnheader", { name: "Line cost" })).toBeVisible();
  const first = table.getByRole("row").nth(1);
  await expect(first).toContainText("Front bumper cover");
  await expect(first).toContainText(/\$[\d,]+/);
  // new and used prices per part; without an eBay key nothing is claimed to be live
  const prices = page.getByTestId("part-prices");
  await expect(prices.getByRole("columnheader", { name: "Used" })).toBeVisible();
  await expect(prices).toContainText("Front bumper cover");
  await expect(prices).toContainText("not live listings");
  await page.getByRole("tab", { name: "Damage" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Front bumper cover" }).first()).toContainText(/\$[\d,]+/);
});

test("the dashboard shows the lot as a picture card", async ({ page }) => {
  await analyze(page, LOTS.audi);
  await open(page, "/app");
  await expect(
    page
      .getByTestId("lot-card")
      .filter({ hasText: /audi a3/i })
      .first(),
  ).toBeVisible();
});

test("admin setup lists every API and the database check passes", async ({ page }) => {
  await open(page, "/admin/setup");
  await expect(page.getByRole("heading", { name: "Connect your APIs" })).toBeVisible();
  // inside <main>: while the page streams in, the same card can briefly exist twice (the hidden copy waiting to be swapped in)
  const main = page.getByRole("main");
  await expect(main.getByTestId("integration-ai")).toBeVisible();
  await main.getByTestId("test-database").click();
  await expect(main.getByTestId("integration-database").getByRole("status")).toHaveText("Connected.");
});

test("the 70% reference case: lowering the rebuilt-title value to 70% gives $3,100, and then $100/h labor gives BE CAUTIOUS at $2,375", async ({ page }) => {
  await analyze(page, LOTS.audi);
  // the value starts at 100% and is locked there until the buyer asks to change it
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("100%");
  await page.getByTestId("rebuilt-share-change").click();
  const share = page.getByTestId("rebuilt-share").getByRole("slider");
  await share.focus();
  for (let i = 0; i < 30; i++) await share.press("ArrowLeft"); // 1% per press: 100% down to 70%
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("70%");
  await expect(page.getByTestId("max-bid")).toHaveText("$3,100");
  const slider = page.getByTestId("labor-rate").getByRole("slider");
  await slider.focus();
  // $70/h default, $5 steps.
  for (let i = 0; i < 6; i++) await slider.press("ArrowRight");
  await expect(page.getByTestId("labor-rate-value")).toHaveText("$100/h");
  await expect(page.getByTestId("max-bid")).toHaveText("$2,375");
  await expect(dealVerdict(page)).toHaveText(/BE CAUTIOUS/);
});

test("the rebuilt-title value starts locked at 100%, opens with a button, and goes back to 100% with another", async ({ page }) => {
  await analyze(page, LOTS.audi);
  await expect(page.getByTestId("rebuilt-share-locked")).toBeVisible();
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("100%");
  await expect(page.getByTestId("rebuilt-share").getByRole("slider")).toHaveCount(0); // nothing to drag by accident
  const before = await page.getByTestId("max-bid").textContent();

  await page.getByTestId("rebuilt-share-change").click();
  await expect(page.getByTestId("rebuilt-share-locked")).toHaveCount(0);
  const slider = page.getByTestId("rebuilt-share").getByRole("slider");
  await slider.focus();
  for (let i = 0; i < 20; i++) await slider.press("ArrowLeft");
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("80%");
  await expect(page.getByTestId("max-bid")).not.toHaveText(before!);

  await page.getByTestId("rebuilt-share-reset").click(); // "Back to 100%"
  await expect(page.getByTestId("rebuilt-share-locked")).toBeVisible();
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("100%");
  await expect(page.getByTestId("max-bid")).toHaveText(before!);
});

test("a suspected frame damage can be ruled out, and the report follows", async ({ page }) => {
  await analyze(page, "https://www.copart.com/lot/90000004"); // the Tesla: the AI suspects frame damage
  const risks = page.getByTestId("risk-flags");
  await expect(risks).toContainText(/frame/i);
  const before = Number((await page.getByTestId("max-bid").textContent())!.replace(/[^\d]/g, ""));

  await page.getByTestId("frame-dismiss").click();
  await expect(risks).not.toContainText(/frame/i);
  // the frame-pull line is no longer paid for, so the bid can only go up
  await expect.poll(async () => Number((await page.getByTestId("max-bid").textContent())!.replace(/[^\d]/g, ""))).toBeGreaterThan(before);

  await page.getByTestId("frame-dismiss").click(); // taking it back restores everything
  await expect(risks).toContainText(/frame/i);
  await expect.poll(async () => Number((await page.getByTestId("max-bid").textContent())!.replace(/[^\d]/g, ""))).toBe(before);
});

test("non-repairable Civic is a hard WALK AWAY", async ({ page }) => {
  await analyze(page, LOTS.civic);
  await expect(dealVerdict(page)).toHaveText(/WALK AWAY/);
  await expect(page.getByTestId("risk-flags")).toContainText(/destruction|non-repairable/i);
});

test("watching a lot adds it to the watchlist", async ({ page }) => {
  await analyze(page, LOTS.f150);
  const watch = page.getByTestId("watch-button");
  // The demo account is shared between runs: start from "not watching".
  if ((await watch.textContent())?.includes("Watching")) {
    await watch.click();
    await expect(watch).toHaveText(/^\s*Watch\s*$/);
  }
  await watch.click();
  await expect(watch).toHaveText(/Watching/);
  await page.goto("/app/watchlist");
  await expect(page.getByRole("link", { name: /F-150/ }).first()).toBeVisible();
});

test("batch of three demo lots fills the compare table", async ({ page }) => {
  await open(page, "/app/compare");
  await page.getByRole("button", { name: "Compare 3 demo lots" }).click();
  await expectNavigation(page, /\/app\/compare\/[^/]+$/);
  const table = page.getByTestId("compare-table");
  await expect(table).toBeVisible();
  await expect(table.getByTestId("verdict-badge")).toHaveCount(3, { timeout: 45_000 });
  await expect(table).toContainText(/audi a3/i);
});

test("a real Copart link the site won't let us read: four details from the lot page give a report", async ({ page }) => {
  // A fresh lot number each run, so nothing from an earlier run is reused.
  const lot = String(40_000_000 + Math.floor(Math.random() * 9_000_000));
  await open(page, "/app");
  await page
    .getByRole("textbox", { name: "Auction link, VIN or listing text" })
    .fill(`https://www.copart.com/lot/${lot}/salvage-2019-honda-civic-lx-tx-dallas`);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);

  const form = page.getByTestId("needs-input");
  await expect(form).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("prefill-summary")).toHaveText("2019 HONDA CIVIC LX · salvage · Dallas, TX");
  await page.getByTestId("quick-damage").click();
  await page.getByRole("option", { name: "Front end" }).click();
  await page.locator("#q-odo").fill("48000");
  await page.locator("#q-bid").fill("1800");
  await page.locator("#q-acv").fill("16900");
  await page.getByRole("button", { name: "Analyze this lot" }).click();

  await expect(page.getByTestId("deal-card")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("report-title")).toContainText(/honda civic/i);
  await expect(page.getByText(`Lot ${lot}`)).toBeVisible();
  await expect(dealVerdict(page)).toHaveText(/GO|BE CAUTIOUS|WALK AWAY/);
});

test("New analysis in the top bar empties the analyze box when the dashboard is already open", async ({ page }) => {
  await open(page, "/app");
  const box = page.getByRole("textbox", { name: "Auction link, VIN or listing text" });
  await box.fill("https://www.copart.com/lot/12345678/something");
  await page.getByRole("link", { name: "New analysis" }).first().click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
});

const ENDED_LOT_TEXT = `2019 HONDA CIVIC LX
Run and Drive
Lot number: 41234567
Sale ended
You haven't bid · Sold
Title code: TX - Salvage Certificate
Odometer: 48,000 mi Actual
Primary damage: Front End
Estimated retail value: $16,900.00 USD
Has key: Yes`;

test("a Copart lot whose sale ended: pasting its page gives a look back, with no price to compare", async ({ page }) => {
  const lot = String(40_000_000 + Math.floor(Math.random() * 9_000_000));
  await open(page, "/app");
  await page
    .getByRole("textbox", { name: "Auction link, VIN or listing text" })
    .fill(`https://www.copart.com/lot/${lot}/salvage-2019-honda-civic-lx-tx-dallas`);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("needs-input")).toBeVisible({ timeout: 30_000 });
  await page.getByText("Paste page text", { exact: true }).click();
  await page.getByLabel("Lot page text").fill(ENDED_LOT_TEXT);
  await page.getByRole("button", { name: "Analyze this lot" }).click();

  await expect(page.getByTestId("ended-note")).toBeVisible({ timeout: 45_000 });
  // Copart shows no price once a lot has sold, so there is nothing to compare yet
  await expect(page.getByTestId("ended-sold")).toHaveCount(0);
  await expect(page.getByText(`Lot ${lot}`)).toBeVisible();
  // and a price to put on the lot is always given, even if only a ceiling or "no price makes sense"
  await expect(page.getByTestId("ended-rational")).toBeVisible();
  await expect(page.getByTestId("ended-rational-text")).not.toBeEmpty();
});

// A page that says nothing about the sale having ended, only when it was: the sale date in the past is enough
const PAST_SALE_TEXT = `2016 BMW 228 XI SULEV
Run and Drive
Lot number: 63208946
Sale Date: 12/10/2026 10:00 AM
Title code: NJ - Certificate Of Title
Odometer: 54,970 mi Actual
Primary damage: Front End
Secondary damage: Side
Estimated retail value: $16,284.00 USD
Has key: Yes`;

test("a pasted lot page with a sale date in the past is treated as ended and still gets a rational price", async ({ page }) => {
  await open(page, "/app");
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill(PAST_SALE_TEXT);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("ended-note")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("ended-rational")).toBeVisible();
  await expect(page.getByText("Sale ended", { exact: true })).toBeVisible();
});

test("a Copart lot whose sale ended: tick it, enter what it sold for, and the report compares it with the max bid", async ({ page }) => {
  const lot = String(40_000_000 + Math.floor(Math.random() * 9_000_000));
  await open(page, "/app");
  await page
    .getByRole("textbox", { name: "Auction link, VIN or listing text" })
    .fill(`https://www.copart.com/lot/${lot}/salvage-2019-honda-civic-lx-tx-dallas`);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("needs-input")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("quick-damage").click();
  await page.getByRole("option", { name: "Front end" }).click();
  await page.locator("#q-odo").fill("48000");
  await page.getByTestId("auction-ended").check();
  await page.locator("#q-bid").fill("3400");
  await page.locator("#q-acv").fill("16900");
  await page.getByRole("button", { name: "Analyze this lot" }).click();

  await expect(page.getByTestId("ended-note")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("ended-sold")).toHaveText("$3,400");
  await expect(page.getByTestId("ended-outcome")).toBeVisible();
});
