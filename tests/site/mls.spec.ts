import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
const late = (p: Page) => p.route("**/data/mls/**", r => r.fulfill({ body: readFileSync(`tests/fixtures/late-mls/${r.request().url().split("/").at(-1)!.split("?")[0]}`), contentType: "application/json" }));
const start = async (p: Page, team: string) => { await p.goto("/?league=mls"); await p.getByRole("button", { name: team, exact: true }).click(); await expect(p.locator("#odds")).toContainText("%"); };
test("before the first game every part works", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.setViewportSize({ width: 360, height: 760 }); await start(page, "Portland");
  expect(Math.abs(parseFloat((await page.locator("#odds").textContent())!) - 53.3)).toBeLessThan(3);
  await expect(page.getByText("The season starts Friday, February 19, and every team is level: 8 places for the 15 teams in the West.")).toBeVisible();
  await page.getByRole("button", { name: "Play season" }).click();
  const w = page.getByRole("region", { name: "What if" }); await w.getByLabel("Only Portland").check();
  for (let i = 0; i < 3; i++) await w.getByRole("button", { name: "Portland", exact: true }).nth(i).click();
  await expect(page.locator("#then")).toContainText("%", { timeout: 15000 }); const win = parseFloat((await page.locator("#then").textContent())!);
  for (let i = 0; i < 3; i++) await w.getByRole("button", { name: "Draw" }).nth(i).click();
  await expect(page.getByText(/and .* draw|Portland and/).first()).toBeVisible();
  await expect.poll(async () => parseFloat((await page.locator("#then").textContent())!) < win - 8, { timeout: 15000 }).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});
test("a shared draw opens in the right league, on a slow phone, in time", async ({ page }) => {
  await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/?league=mls&team=POR&season=2027&picks=SJ-POR-1_D"); await expect(page.getByRole("list", { name: "Your picks" })).toContainText("Portland and San Jose draw"); const t = Date.now();
  await expect(page.locator("#then")).toContainText("%", { timeout: 15000 }); expect(Date.now() - t).toBeLessThan(3000);
});
test("leagues keep to themselves", async ({ page }) => {
  await start(page, "Minnesota");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Minnesota"); const loons = await page.locator(".arena").evaluate(e => getComputedStyle(e).backgroundColor);
  await page.getByRole("link", { name: "NHL" }).click(); await expect(page.getByText("Who do you follow?")).toBeVisible();
  await page.getByRole("button", { name: "Minnesota", exact: true }).click(); await page.waitForTimeout(500);
  expect(await page.locator(".arena").evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe(loons);
  await page.goto("/?league=mls"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Minnesota");
  await page.goto("/"); await expect(page.getByRole("img", { name: /Minnesota highlighted/ })).toBeVisible(); await expect(page.locator(".rink.mls")).toBeVisible();
  await page.goto("/?team=ANA&season=2026-27&picks=COL-ANA-1_H"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anaheim"); await expect(page.locator(".rink.nhl")).toBeVisible();
});
test("favorites saved before MLS still open the NHL", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("playoff-odds:favorites", '["ANA"]')); await page.goto("/"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anaheim");
});
test("October: three results, the table, and every finish", async ({ page }) => {
  await late(page); await page.setViewportSize({ width: 360, height: 760 }); await start(page, "Dallas");
  await expect(page.locator(".three").first()).toContainText("Draw");
  await page.getByLabel("League standings").check();
  const pts = await page.locator("#standings .t:not(.hd) span:nth-child(3)").allTextContents(); expect(pts.map(Number)).toEqual(pts.map(Number).sort((a, b) => b - a)); expect(pts.length).toBe(15);
  await expect(page.locator(".t.cut")).toHaveCount(1); await expect(page.locator("#standings .goals")).toBeVisible();
  await expect(page.getByText(/\d games still matter, with [\d,]+ possible finishes/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test("club and odds never touch, for any club at any width", async ({ page }) => {
  await page.route("**/odds.json", async r => { const j = await (await r.fetch()).json(); j.days.at(-1).strength.fill(0.9999); await r.fulfill({ json: j }); }); await start(page, "Portland");
  for (const width of [320, 360, 390, 430, 700, 1200]) { await page.setViewportSize({ width, height: 800 });
    for (const team of await page.getByLabel("Choose a team").locator("option").evaluateAll(o => o.map(x => (x as HTMLOptionElement).value))) { await page.getByLabel("Choose a team").selectOption(team);
      const m = await page.evaluate(() => new Promise<number[]>(done => requestAnimationFrame(() => requestAnimationFrame(() => { const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(); done([r("#odds").left - r(".pick").right, innerWidth - r("#odds").right]); })))); expect([width, team, m[0] >= 4, m[1] >= 8]).toEqual([width, team, true, true]); } }
});
