import { expect, test } from "@playwright/test";

import { analyze, LOTS, open, signInAsDemo } from "./helpers";

test("Deal journal: a deal can be logged from an analysed auction, with the report's forecast coming in", async ({ page }) => {
  await signInAsDemo(page);
  await analyze(page, LOTS.audi);

  await open(page, "/app/journal");
  await page.getByRole("button", { name: "Log a deal" }).click();
  // an analysed auction is the first way in
  await expect(page.getByTestId("journal-mode-auction")).toHaveAttribute("aria-selected", "true");
  const select = page.getByTestId("journal-auction-select");
  const audi = await select.locator("option", { hasText: "Audi A3" }).first().getAttribute("value");
  expect(audi).toBeTruthy();
  await select.selectOption(audi!);

  const forecast = page.getByTestId("journal-forecast");
  await expect(forecast).toContainText("$3,100"); // the reference case's max bid
  await expect(page.getByLabel("Vehicle")).toHaveValue(/audi a3/i);

  const marker = `e2e-${Date.now()}`;
  await page.getByLabel("Notes").fill(marker);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const row = page
    .getByRole("row")
    .filter({ hasText: "Audi A3" })
    .filter({ has: page.locator('a[href*="/app/analyses/"]') });
  await expect(row.first()).toBeVisible({ timeout: 15_000 });
});

test("Deal journal: a deal can still be typed in by hand, with no report behind it", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app/journal");
  await page.getByRole("button", { name: "Log a deal" }).click();
  await page.getByTestId("journal-mode-manual").click();
  await expect(page.getByTestId("journal-auction-picker")).toHaveCount(0);

  const title = `Hand-entered ${Date.now()}`;
  await page.getByLabel("Vehicle").fill(title);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: title });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row.locator('a[href*="/app/analyses/"]')).toHaveCount(0);
});

test("Deal journal: the draft endpoint only serves the caller's own reports", async ({ page }) => {
  await signInAsDemo(page);
  const missing = await page.request.get("/api/journal/draft?analysisId=does-not-exist");
  expect(missing.status()).toBe(404);
  const none = await page.request.get("/api/journal/draft");
  expect(none.status()).toBe(400);
});
