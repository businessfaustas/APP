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
