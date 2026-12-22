import { expect, test } from "@playwright/test";

import { resetDemoRateLimit } from "./db";
import { expectNavigation, LOTS, open, signInAsDemo } from "./helpers";

/** Why the car is bought, chosen next to the analysis box: it sets the margin the report's max bid keeps. */
test.describe.configure({ mode: "serial" });
test.beforeAll(resetDemoRateLimit);

const maxBid = async (page: import("@playwright/test").Page) => Number(((await page.getByTestId("max-bid").textContent()) ?? "").replace(/[^\d]/g, ""));

async function analyzeWith(page: import("@playwright/test").Page, choice: "RESELL" | "PERSONAL" | "CUSTOM", margin?: string) {
  await open(page, "/app");
  const box = page.getByRole("main").getByTestId("purpose-choice").first();
  await box.getByTestId(`purpose-${choice}`).click();
  if (margin !== undefined) await box.getByTestId("purpose-margin").fill(margin);
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill(LOTS.audi);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("deal-card")).toBeVisible({ timeout: 45_000 });
}

test("a resale keeps the profit target, a car kept for oneself gets a fair price, and Other takes a typed margin", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app");
  const box = page.getByRole("main").getByTestId("purpose-choice").first();
  await expect(box.getByTestId("purpose-RESELL")).toHaveAttribute("aria-checked", "true");
  await expect(box.getByTestId("purpose-hint")).toContainText("profit target");

  // for a resale: the reference figures, and no purpose note
  await analyzeWith(page, "RESELL");
  await expect(page.getByTestId("max-bid")).toHaveText("$7,950");
  await expect(page.getByTestId("purpose-note")).toHaveCount(0);

  // for myself: only a small saving is asked for, so the max bid is higher, and the report says what it means
  await analyzeWith(page, "PERSONAL");
  await expect(page.getByTestId("purpose-note")).toContainText("fair price");
  const personal = await maxBid(page);
  expect(personal).toBeGreaterThan(7950);
  expect(personal).toBeLessThanOrEqual(10_425);

  // Other with no margin at all: the max bid is the break-even price
  await analyzeWith(page, "CUSTOM", "0");
  await expect(page.getByTestId("purpose-note")).toContainText("0%");
  expect(await maxBid(page)).toBeGreaterThanOrEqual(personal);
});

test("a margin that is not a number stops the analysis from starting", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app");
  const box = page.getByRole("main").getByTestId("purpose-choice").first();
  await box.getByTestId("purpose-CUSTOM").click();
  await box.getByTestId("purpose-margin").fill("abc");
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill(LOTS.audi);
  await expect(page.getByRole("button", { name: "Analyze", exact: true })).toBeDisabled();
  await box.getByTestId("purpose-margin").fill("12");
  await expect(page.getByRole("button", { name: "Analyze", exact: true })).toBeEnabled();
});

test("Settings offers the same choice as the starting point", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app/settings");
  const choice = page.getByRole("main").getByTestId("settings-purpose").first();
  await expect(choice).toBeVisible();
  await expect(choice.getByRole("radio").or(choice.getByRole("button")).first()).toBeVisible();
});
