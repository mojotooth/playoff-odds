import { expect, test, type Page } from "@playwright/test";
const start = async (p: Page, team = "Anaheim") => { await p.goto("/"); await p.getByRole("button", { name: team, exact: true }).click(); await expect(p.locator("#odds")).toContainText("%"); };
for (const width of [360, 1200]) test(`fits at ${width}px`, async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.setViewportSize({ width, height: 800 });
  await start(page, "Philadelphia"); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(errors).toEqual([]);
});
test("first visit asks for a team, and remembers it", async ({ page }) => {
  await start(page);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anaheim");
  await expect(page.getByRole("heading", { name: "Root for" })).toBeVisible();
});
test("works with storage blocked", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }));
  await start(page);
});
test("going back in time hides today-only parts, and returns", async ({ page }) => {
  await start(page);
  const s = page.getByLabel("Day of the season"); await s.focus(); await page.keyboard.press("Home");
  await expect(page.getByText("every team is level")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Root for" })).toBeHidden();
  await page.getByRole("button", { name: "Back to today" }).click();
  await expect(page.getByRole("heading", { name: "Root for" })).toBeVisible();
});
test("switching to coin flips changes the odds", async ({ page }) => {
  await start(page); const a = await page.locator("#odds").textContent();
  await page.getByLabel("Coin flips").check(); await expect(page.locator("#odds")).not.toHaveText(a!);
});
test("old data says so", async ({ page }) => {
  await page.route("**/status.json", r => r.fulfill({ json: { updatedAt: "2026-12-01T12:00:00Z", source: "espn", problem: ["x"] } }));
  await start(page); await expect(page.getByRole("status")).toContainText("Scores last updated Dec 1");
});
test("a failed load can be retried", async ({ page }) => {
  let down = true; await page.route("**/odds.json", r => down ? r.abort() : r.continue());
  await page.goto("/"); await expect(page.getByRole("heading", { name: "Scores didn't load" })).toBeVisible();
  down = false; await page.getByRole("button", { name: "Try again" }).click(); await expect(page.getByText("Who do you follow?")).toBeVisible();
});
test("contacts no one else", async ({ page }) => {
  const hosts = new Set<string>(); page.on("request", r => { if (r.url().startsWith("http")) hosts.add(new URL(r.url()).host); });
  await start(page); expect([...hosts]).toEqual(["localhost:4199"]);
});
