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
test("city and odds never touch, for any team at any width", async ({ page }) => {
  await page.route("**/odds.json", async r => { const j = await (await r.fetch()).json(); j.days.at(-1).strength.fill(0.9999); await r.fulfill({ json: j }); });
  await start(page);
  for (const width of [320, 360, 390, 430, 700, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    for (const team of await page.getByLabel("Choose a team").locator("option").evaluateAll(o => o.map(x => (x as HTMLOptionElement).value))) {
      await page.getByLabel("Choose a team").selectOption(team);
      const m = await page.evaluate(() => new Promise<number[]>(done => requestAnimationFrame(() => requestAnimationFrame(() => { const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(); done([r("#odds").left - r(".pick").right, innerWidth - r("#odds").right, r(".pick").left, parseFloat(getComputedStyle(document.querySelector("h1")!).fontSize)]); }))));
      expect([width, team, m[0] >= 4, m[1] >= 8, m[2] >= 8, m[3] >= 24]).toEqual([width, team, true, true, true, true]);
    }
  }
});
test("arrows move one day, holding keeps going, and the ends hold", async ({ page }) => {
  await start(page);
  const date = page.locator(".days b"), slider = page.getByLabel("Day of the season"), back = page.getByRole("button", { name: "Previous day" }), on = page.getByRole("button", { name: "Next day" });
  const max = Number(await slider.getAttribute("max")), first = await date.textContent();
  await on.click({ force: true }); await expect(slider).toHaveValue(String(max));
  await back.click(); await expect(slider).toHaveValue(String(max - 1)); await expect(date).not.toHaveText(first!);
  await back.click(); await back.click(); await expect(slider).toHaveValue(String(max - 3));
  await on.focus(); await page.keyboard.press("Enter"); await expect(slider).toHaveValue(String(max - 2));
  await back.hover(); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up();
  const held = Number(await slider.inputValue()); expect(held).toBeLessThan(max - 5);
  await page.waitForTimeout(400); expect(Number(await slider.inputValue())).toBe(held);
  await slider.fill("0"); await back.click({ force: true }); await expect(slider).toHaveValue("0");
});
test("before opening night the page still works", async ({ page }) => {
  const get = async (n: string) => (await page.request.get(`/data/nhl/2026-27/${n}.json`)).json(), odds = await get("odds"), today = await get("today"), season = await get("season");
  odds.days.length = 1; today.through = odds.days[0].date; today.next = season.games[0].date;
  season.games = season.games.map(({ outcome, homeGoals, awayGoals, ...g }: any) => g);
  await page.route("**/odds.json", r => r.fulfill({ json: odds })); await page.route("**/today.json", r => r.fulfill({ json: today })); await page.route("**/season.json", r => r.fulfill({ json: season }));
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await start(page); await expect(page.getByText("every team is level")).toBeVisible(); expect(errors).toEqual([]);
});
test("league standings follow the league's order and are remembered", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 }); await start(page, "Washington");
  await page.getByLabel("League standings").check();
  const rows = async (g: string) => page.getByRole("group", { name: g, exact: true }).getByRole("button").evaluateAll(b => b.map(x => ({ team: x.children[0].textContent, pts: Number(x.children[2].textContent), gp: x.children[1].textContent!.split("-").reduce((s, n) => s + Number(n), 0) })));
  const [atl, met, wc] = [await rows("Atlantic"), await rows("Metropolitan"), await rows("Wild card")];
  expect([atl.length, met.length, wc.length]).toEqual([3, 3, 10]);
  for (const g of [atl, met, wc]) for (let i = 1; i < g.length; i++) expect(g[i - 1].pts > g[i].pts || g[i - 1].pts === g[i].pts && g[i - 1].gp <= g[i].gp).toBe(true);
  await expect(page.locator(".t.cut")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.reload(); await expect(page.getByLabel("League standings")).toBeChecked();
});
