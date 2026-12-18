import { expect, test } from "@playwright/test";

import { expectNavigation, open, signInAsDemo } from "./helpers";

/** A lot link the reader can't open (e2e has no network), so the report waits for details: a row that can be thrown away. */
async function startWaitingReport(page: import("@playwright/test").Page): Promise<string> {
  const lot = String(50_000_000 + Math.floor(Math.random() * 9_000_000));
  await open(page, "/app");
  await page
    .getByRole("textbox", { name: "Auction link, VIN or listing text" })
    .fill(`https://www.copart.com/lot/${lot}/salvage-2019-honda-civic-lx-tx-dallas`);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("needs-input")).toBeVisible({ timeout: 30_000 });
  return lot;
}

test("History: a report can be deleted from its row, after a question", async ({ page }) => {
  await signInAsDemo(page);
  const lot = await startWaitingReport(page);
  await open(page, "/app/history");
  const row = page.getByRole("row").filter({ hasText: lot });
  await expect(row).toHaveCount(1);

  await row.getByTestId("row-delete").click();
  const dialog = page.getByTestId("delete-dialog");
  await expect(dialog).toBeVisible();
  // saying no keeps it
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toHaveCount(1);

  await row.getByTestId("row-delete").click();
  await page.getByTestId("confirm-delete").click();
  await expect(page.getByRole("row").filter({ hasText: lot })).toHaveCount(0, { timeout: 15_000 });
  // and it is really gone, not just hidden
  await open(page, "/app/history");
  await expect(page.getByRole("row").filter({ hasText: lot })).toHaveCount(0);
});

test("History: tick several reports and delete them together", async ({ page }) => {
  await signInAsDemo(page);
  const first = await startWaitingReport(page);
  const second = await startWaitingReport(page);
  await open(page, "/app/history");
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);

  for (const lot of [first, second]) await page.getByRole("row").filter({ hasText: lot }).getByTestId("row-select").check();
  const bar = page.getByTestId("selection-bar");
  await expect(bar).toBeVisible();
  await expect(page.getByTestId("delete-selected")).toContainText("(2)");

  await page.getByTestId("delete-selected").click();
  await expect(page.getByTestId("delete-dialog")).toContainText("Delete 2 reports?");
  await page.getByTestId("confirm-delete").click();
  await expect(page.getByRole("row").filter({ hasText: first })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole("row").filter({ hasText: second })).toHaveCount(0);
  await expect(page.getByTestId("selection-bar")).toHaveCount(0);
});
