import { expect, test } from "@playwright/test";

import { seedDemoPayment } from "./db";
import { open, signInAsDemo } from "./helpers";

test("Billing shows plan credits and purchased credits apart, a credit history that ends at the balance, and the payment list", async ({ page }) => {
  const seeded = await seedDemoPayment();
  await signInAsDemo(page);
  await open(page, "/app/billing");
  // streamed pages briefly hold a hidden copy of the content outside <main>, so every lookup stays inside it
  const main = page.getByRole("main");

  await expect(main.getByTestId("plan-credits")).toBeVisible();
  await expect(main.getByTestId("purchased-credits")).toContainText("Never expire");
  const totalLine = await main.getByTestId("credits-total").innerText();
  const total = Number(/(\d+)\s+credits? available in total/.exec(totalLine)?.[1]);
  expect(total).toBeGreaterThanOrEqual(0);
  await expect(main.getByTestId("credits-total")).toContainText("One credit = one complete vehicle investment analysis");

  // the newest entry in the credit history ends at the balance shown above
  const rows = main.getByTestId("credit-history").getByTestId("credit-row");
  await expect(rows.first()).toBeVisible();
  await expect(rows.first().getByTestId("credit-balance")).toHaveText(String(total));

  const history = main.getByTestId("payment-history");
  await expect(history).toBeVisible();
  await expect(history.getByRole("link", { name: "Refund policy" })).toHaveAttribute("href", "/refunds");
  if (seeded) {
    const row = history.getByTestId("payment-row").first();
    await expect(row).toContainText(/FB-\d{6}/);
    await expect(row).toContainText("10 reports");
    await expect(row).toContainText("€29.00");
    await expect(row).toContainText("incl. €5.03 tax");
    await expect(row).toContainText("Paid");
    await expect(row.getByRole("link", { name: "View" })).toHaveAttribute("href", "https://invoice.example.test/i/1");
    await expect(row.getByRole("link", { name: "PDF" })).toHaveAttribute("href", "https://invoice.example.test/i/1.pdf");
  }
});

test("The pack prices say what is shown: total package price or price per report, and what a credit buys", async ({ page }) => {
  await open(page, "/pricing");
  await expect(page.getByText("Total package price", { exact: true })).toBeVisible();
  await expect(page.getByText("Price per report", { exact: true })).toBeVisible();
  await expect(page.getByText(/Every credit gives you one complete vehicle investment analysis/).first()).toBeVisible();
  await expect(page.getByText("Credits never expire").first()).toBeVisible();
});

test("The refund policy page says who gets what back, and the footer links to it", async ({ page }) => {
  await open(page, "/refunds");
  await expect(page.getByRole("heading", { level: 1, name: "Refund policy" })).toBeVisible();
  await expect(page.getByText("Within 14 days of buying a pack")).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Refund policy" })).toBeVisible();
});
