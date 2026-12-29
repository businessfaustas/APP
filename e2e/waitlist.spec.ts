import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { open, signInAsDemo } from "./helpers";

/**
 * The waitlist, from the admin's switch to the visitor's form and back. The switch is site-wide, so this relies on the config's one
 * worker: no other test runs while it is on.
 */
async function setWaitlist(admin: Page, on: boolean) {
  const res = await admin.request.post("/api/admin/waitlist", { data: { on } });
  expect(res.ok()).toBe(true);
}

async function seriousProblems(page: Page) {
  // the page's own fade-ins would read as low contrast while they run
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`);
}

test("with the waitlist on, a visitor leaves an address instead of signing up, and the admin sees it", async ({ page, browser }) => {
  const email = `visitor-${Date.now()}@example.com`;
  await signInAsDemo(page);
  const visitorContext = await browser.newContext({ reducedMotion: "reduce" });
  try {
    await setWaitlist(page, true);
    const visitor = await visitorContext.newPage();

    await open(visitor, "/");
    await expect(visitor.getByRole("banner").getByRole("link", { name: "Join waitlist" })).toBeVisible();
    await expect(visitor.getByRole("main").getByRole("link", { name: "Analyze a lot" })).toHaveCount(0);
    await expect(visitor.getByTestId("pricing-not-open")).toBeVisible();
    await expect(visitor.getByTestId("pack-grid").getByRole("link", { name: "Join the waitlist" })).toHaveCount(4);
    expect(await seriousProblems(visitor)).toEqual([]);

    const form = visitor.getByTestId("waitlist-form").first();
    await form.getByLabel("Email address").fill("nope");
    await form.getByRole("button", { name: "Notify me" }).click();
    await expect(form.getByRole("alert")).toHaveText("Enter a valid email address.");
    await form.getByLabel("Email address").fill(email);
    await form.getByRole("button", { name: "Notify me" }).click();
    await expect(visitor.getByTestId("waitlist-done").first()).toContainText(email);

    await open(visitor, "/login?mode=signup");
    await expect(visitor.getByTestId("signups-closed")).toBeVisible();
    await expect(visitor.getByRole("tab")).toHaveCount(0);
    await open(visitor, "/waitlist?closed=1");
    await expect(visitor.getByRole("main")).toContainText("New accounts aren't open yet");
    expect(await seriousProblems(visitor)).toEqual([]);

    await open(page, "/admin/waitlist");
    await expect(page.getByTestId("waitlist-state")).toHaveText("The waitlist is ON");
    await expect(page.getByRole("main").getByRole("cell", { name: email, exact: true })).toBeVisible();
    const csv = await (await page.request.get("/api/admin/waitlist")).text();
    expect(csv).toContain(email);
    page.on("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: `Remove ${email}` }).click();
    await expect(page.getByRole("main").getByRole("cell", { name: email, exact: true })).toHaveCount(0);

    // the switch opens the site again
    await page.getByTestId("waitlist-switch").click();
    await expect(page.getByTestId("waitlist-state")).toHaveText("The waitlist is OFF");
    await open(visitor, "/waitlist");
    await expect(visitor).toHaveURL(/\/$/);
    await expect(visitor.getByRole("banner").getByRole("link", { name: "Analyze a lot" })).toBeVisible();
    await expect(visitor.getByTestId("waitlist-form")).toHaveCount(0);
  } finally {
    await setWaitlist(page, false);
    await visitorContext.close();
  }
});
