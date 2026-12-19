import { expect, test } from "@playwright/test";

import { analyze, expectNavigation, LOTS, open, signInAsDemo } from "./helpers";

/** The demo account is shared with every other test, so each run puts its settings back, even when an assertion fails. */
async function restoreUsDefaults(page: import("@playwright/test").Page) {
  const res = await page.request.post("/api/setup", { data: { resale: { kind: "US", homeZip: "77002" }, hasLicence: true } });
  expect(res.ok()).toBe(true);
}

test("the one-time setup turns three answers into export settings", async ({ page }) => {
  await signInAsDemo(page);
  try {
    await open(page, "/app/setup");
    const save = page.getByTestId("setup-save");
    await expect(save).toBeDisabled(); // nothing answered yet

    await page.getByRole("radio", { name: /Export to Lithuania/ }).check();
    await expect(page.getByText("Do you have a VAT number?")).toBeVisible(); // asked only for an export
    await page.getByRole("radio", { name: /Yes, I'm VAT-registered/ }).check();
    await expect(save).toBeDisabled(); // the licence question is still open
    await page.getByRole("radio", { name: /Through a broker/ }).check();
    await page.getByLabel(/broker's fee per car/i).fill("450");
    await expect(save).toBeEnabled();
    await save.click();
    await expectNavigation(page, /\/app$/);

    const { settings } = (await (await page.request.get("/api/settings")).json()) as { settings: Record<string, unknown> };
    expect(settings).toMatchObject({ exitStrategy: "EXPORT", vatRecoverable: true, buyerType: "PUBLIC_VIA_BROKER", brokerFee: 450, rebuiltFactorBps: 10000 });
    expect(settings.exportProfileId).toBeTruthy();

    // the share starts at 100% in the settings and in What if?, locked until the buyer presses "Change value percentage"
    await open(page, "/app/settings");
    await expect(page.getByTestId("settings-rebuilt-value").first()).toHaveText("100%");
    await expect(page.locator("#s-rb")).toHaveCount(0);
    await page.getByTestId("settings-rebuilt-change").first().click();
    await expect(page.locator("#s-rb").first()).toBeEnabled();
    await expect(page.locator("#s-rb").first()).toHaveValue("100");
    await analyze(page, LOTS.audi);
    const share = page.getByTestId("rebuilt-share");
    await expect(page.getByTestId("rebuilt-share-value")).toHaveText("100%", { timeout: 15_000 });
    await expect(page.getByTestId("rebuilt-export-hint")).toBeVisible();
    await expect(share.getByRole("slider")).toHaveCount(0); // locked
    await page.getByTestId("rebuilt-share-change").click();
    await share.getByRole("slider").focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
    await expect(page.getByTestId("rebuilt-share-value")).toHaveText("90%");
  } finally {
    await restoreUsDefaults(page);
  }
});

test("a US reseller is asked for a ZIP and no VAT question", async ({ page }) => {
  await signInAsDemo(page);
  try {
    await open(page, "/app/setup");
    await page.getByRole("radio", { name: /In the USA/ }).check();
    await expect(page.getByText("Do you have a VAT number?")).toHaveCount(0);
    await page.getByLabel(/Your US ZIP code/).fill("6060");
    await expect(page.getByText("Enter a 5-digit US ZIP code.")).toBeVisible();
    await page.getByLabel(/Your US ZIP code/).fill("60601");
    await page.getByRole("radio", { name: /With my own licence/ }).check();
    await page.getByTestId("setup-save").click();
    await expectNavigation(page, /\/app$/);
    const { settings } = (await (await page.request.get("/api/settings")).json()) as { settings: Record<string, unknown> };
    expect(settings).toMatchObject({ exitStrategy: "RETAIL_REBUILT", homeZip: "60601", buyerType: "LICENSED_DEALER" });
  } finally {
    await restoreUsDefaults(page);
  }
});

test('"Don\'t see your country?" prices an export to any country', async ({ page }) => {
  await signInAsDemo(page);
  try {
    await open(page, "/app/setup");
    const save = page.getByTestId("setup-save");
    await page.getByRole("radio", { name: /Don't see your country/ }).check();
    const other = page.getByTestId("setup-other");
    await other.getByLabel("Your country").selectOption({ label: "Spain" });
    // the usual duty and VAT of an EU country are filled in, and can be changed
    await expect(page.getByLabel(/Import duty/)).toHaveValue("10");
    await expect(page.getByLabel("VAT (%)")).toHaveValue("21");
    await page.getByLabel("VAT (%)").fill("20,5");
    await page.getByRole("radio", { name: /^No/ }).check();
    await page.getByRole("radio", { name: /With my own licence/ }).check();
    await expect(save).toBeEnabled();

    // a country with no known figures needs the buyer's own before saving
    await other.getByLabel("Your country").selectOption({ label: "Ukraine" });
    await expect(page.getByLabel(/Import duty/)).toHaveValue("");
    await expect(save).toBeDisabled();
    await page.getByLabel(/Import duty/).fill("5");
    await page.getByLabel("VAT (%)").fill("20");
    await expect(save).toBeEnabled();
    await save.click();
    await expectNavigation(page, /\/app$/);

    const { settings } = (await (await page.request.get("/api/settings")).json()) as { settings: Record<string, unknown> };
    expect(settings).toMatchObject({ exitStrategy: "EXPORT", vatRecoverable: false, buyerType: "LICENSED_DEALER" });
    expect(settings.exportProfileId).toBeTruthy();
  } finally {
    await restoreUsDefaults(page);
  }
});

test("the settings page links to the setup", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app/settings");
  await page.getByRole("link", { name: "Run the setup again" }).click();
  await expect(page).toHaveURL(/\/app\/setup$/);
});

test("the analyze box prices one report for the country the car is sold in, and the report can price it for another", async ({ page }) => {
  await signInAsDemo(page);
  await open(page, "/app");
  // While the dashboard streams in, React keeps a second, hidden copy of it (<div hidden id="S:1">) for a moment before
  // swapping it into place; getByTestId also matches hidden elements, so only count the one a visitor can see.
  const market = page.locator('[data-testid="market-select"]:visible');
  await expect(market).toHaveValue("US"); // the demo account resells in the USA
  const options = await market.locator("option").allTextContents();
  expect(options[0]).toBe("United States");
  expect(options).toContain("Lithuania");
  expect(options.at(-1)).toBe("Another country…");

  await market.selectOption("LT");
  await page.getByRole("textbox", { name: "Auction link, VIN or listing text" }).fill(LOTS.audi);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expectNavigation(page, /\/app\/analyses\/[^/]+$/);
  await expect(page.getByTestId("deal-card")).toBeVisible({ timeout: 45_000 });
  // an export: the rebuilt-title share starts at 100%, while the saved settings are still the US ones
  await expect(page.getByTestId("rebuilt-share-value")).toHaveText("100%", { timeout: 15_000 });
  const { settings } = (await (await page.request.get("/api/settings")).json()) as { settings: Record<string, unknown> };
  expect(settings).toMatchObject({ exitStrategy: "RETAIL_REBUILT" });

  // the report says which country it is priced for, and offers the others (the USA among them)
  const picker = page.getByTestId("market-picker");
  await expect(picker).toContainText("Priced for Lithuania");
  const others = await picker.locator("option").allTextContents();
  expect(others).toContain("United States");
  expect(others).not.toContain("Lithuania");
});
