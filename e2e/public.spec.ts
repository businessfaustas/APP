import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("landing page shows the live sample report and pricing", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Know your max bid before you bid.");
  await expect(page.locator("#sample")).toContainText("$3,100");
  await expect(page.locator("#pricing")).toContainText("€17");
  await expect(page.locator("#pricing")).toContainText("€29");
  await expect(page.locator("#pricing")).toContainText("€199");
  await page.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy Policy");
});

test("the landing page shows a lobby of cars that take turns, with no buttons on it", async ({ page }) => {
  await open(page, "/");
  const lobby = page.getByTestId("car-lobby").first();
  const active = () => lobby.locator('[data-active="true"]').getAttribute("data-src");
  const first = await active();
  expect(first, "starts on the wrecked sedan the scan marks").toBe("/cars/sedan-wrecked.webp");
  await expect.poll(active, { timeout: 15_000 }).not.toBe(first);
  await expect(lobby.getByRole("button")).toHaveCount(0);
});

test("the card beside the headline shows each car's own lot: the name, bid limit and score change with the car", async ({ page }) => {
  await open(page, "/");
  const lobby = page.getByTestId("car-lobby").first();
  const card = lobby.locator("xpath=ancestor::div[contains(@class,'top-line')][1]");
  const seen = new Map<string, string>();
  for (let i = 0; i < 60 && seen.size < 3; i++) {
    const src = await lobby.locator('[data-active="true"]').getAttribute("data-src");
    if (src && !seen.has(src)) {
      await page.waitForTimeout(700); // the card follows the car a moment after it slides in
      seen.set(src, await card.innerText());
    }
    await page.waitForTimeout(500);
  }
  expect(seen.size, "three different cars took a turn").toBe(3);
  const texts = [...seen.values()];
  const bids = texts.map((t) => /\$[\d,]+/.exec(t)?.[0]);
  expect(new Set(bids).size, `a different bid limit for each car: ${bids.join(" ")}`).toBe(3);
  expect(texts[0]).toContain("2019 Audi A3");
  expect(texts[0]).toContain("$3,100");
  expect(texts.join(" ")).toContain("Audi RS6 Avant");
  expect(texts.join(" ")).toContain("Tesla Model 3");
  expect(seen.has("/cars/coupe.webp"), "the low-resolution yellow coupe is gone").toBe(false);
});

test("the sign-up check answers yes or no for a phone number and an email, and refuses nonsense", async ({ request }) => {
  const ok = await request.post("/api/auth/trial-check", { data: { email: "nobody.e2e@example.com", phone: "+37060099911" } });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ phoneTaken: false, emailTaken: false });
  expect((await request.post("/api/auth/trial-check", { data: { email: "not-an-email", phone: "+37060099911" } })).status()).toBe(400);
  expect((await request.post("/api/auth/trial-check", { data: { email: "nobody.e2e@example.com", phone: "123" } })).status()).toBe(400);
});

test("signed-out visitors are sent to sign in, keeping where they were going", async ({ page }) => {
  await page.goto("/app/watchlist");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fwatchlist/);
});
