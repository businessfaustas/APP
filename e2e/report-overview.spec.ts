import { expect, test } from "@playwright/test";

import { analyze, LOTS, signInAsDemo } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signInAsDemo(page);
});

test("the Overview explains the verdict: checks, score, bid chart and the car's photos", async ({ page }) => {
  await analyze(page, LOTS.audi);

  await expect(page.getByTestId("hero-photo")).toBeVisible();
  await expect(page.getByTestId("profit-tile")).toContainText("$2,518");

  await expect(page.getByTestId("why-card")).toContainText("9 checks, all clear");
  await expect(page.getByTestId("score-built")).toContainText("How the score of 73 was built");

  const chart = page.getByTestId("bid-chart");
  await expect(chart).toBeVisible();
  // Before anything is touched the readout is at the max bid and shows the reference numbers.
  await expect(chart).toContainText("Win at $3,100");
  await expect(chart).toContainText("$4,379");
  await expect(chart).toContainText("$2,518");

  // The market tile shows the ads the price is based on, each with a way to open it.
  await expect(page.getByTestId("market-tile")).toContainText("Same car, clean title");
  // An ad whose page gave no picture says so; a drawn car would pass for that ad's car.
  await expect(page.getByTestId("market-tile").getByTestId("no-preview").first()).toBeVisible();
});

test("moving over the bid chart changes the bid the readout is for", async ({ page }) => {
  await analyze(page, LOTS.audi);
  const chart = page.getByTestId("bid-chart");
  await chart.scrollIntoViewIfNeeded();
  const svg = chart.locator("svg[role=img]");
  const box = await svg.boundingBox();
  expect(box).not.toBeNull();
  // Near the left edge of the plot: a much lower bid than the $3,100 max.
  await page.mouse.move(box!.x + 80, box!.y + box!.height / 2);
  await expect(chart).not.toContainText("Win at $3,100");
  await expect(chart).toContainText(/Win at \$\d/);
});

test("the Terms list opens from the side column, from a word in the report, and finds a term by search", async ({ page }) => {
  await analyze(page, LOTS.audi);

  await page.getByRole("tab", { name: "Terms" }).click();
  const list = page.getByTestId("terms-list");
  await expect(list).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the terms" }).fill("calibration");
  await expect(list.getByText("ADAS calibration")).toBeVisible();
  await expect(list.getByText("Salvage title")).toHaveCount(0);

  // Tapping a word in the report brings its explanation up (and clears the search).
  await page.getByRole("tab", { name: "What if?" }).click();
  await page.getByTestId("deal-card").locator('[data-term="roi"]').first().click();
  await expect(page.getByTestId("terms-list")).toBeVisible();
  await expect(page.getByTestId("terms-list").getByText("Profit divided by everything you spend")).toBeVisible();
});

test("on a phone the Terms button opens a drawer with the list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await analyze(page, LOTS.audi);
  await page.getByRole("button", { name: "Terms" }).click();
  await expect(page.getByTestId("terms-list")).toBeVisible();
  await expect(page.getByTestId("terms-list").getByText("Clean title")).toBeVisible();
});

test("the report says how far to trust the repair estimate, what the photos can't show and that prices are asking prices", async ({ page }) => {
  await analyze(page, LOTS.audi);

  // Repair: every line has a confidence level, and the estimate is split by how sure we are of it.
  await page.getByRole("tab", { name: "Repair" }).click();
  await expect(page.getByTestId("repair-reliability")).toContainText("How much of this estimate can you rely on?");
  await expect(page.getByTestId("repair-table").locator("[data-confidence]").first()).toBeVisible();
  await expect(page.getByTestId("ai-limits")).toContainText("What photos can't show");
  await expect(page.getByTestId("ai-limits")).toContainText("Frame and body structure");

  // Market: prices are asking prices, and the steps to the resale value are listed.
  await page.getByRole("tab", { name: "Market" }).click();
  await expect(page.getByTestId("asking-notice")).toContainText("Asking prices, not sold prices");
  await expect(page.getByTestId("valuation-build")).toContainText("How the resale value was built");

  // Logistics: the same car in each export country.
  await page.getByRole("tab", { name: "Logistics" }).click();
  const compare = page.getByTestId("country-compare");
  await expect(compare).toContainText("The same car, landed in each country");
  await expect(compare.locator("[data-country=LT]")).toBeVisible();
  await expect(compare.locator("[data-country=DE]")).toBeVisible();
});

test("the methodology page is public and says what the numbers rest on", async ({ page }) => {
  await page.goto("/methodology");
  const article = page.getByTestId("methodology");
  await expect(article.getByRole("heading", { level: 1 })).toHaveText("How FlagBid calculates a bid");
  await expect(article).toContainText("never completed sales");
  await expect(article).toContainText("What photos cannot show");
  await expect(article).toContainText("We do not publish accuracy figures yet");
});
