import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
const saved = (dir: string) => (p: Page) => p.route("**/data/mls/**", r => r.fulfill({ body: readFileSync(`tests/fixtures/${dir}/${r.request().url().split("/").at(-1)!.split("?")[0]}`), contentType: "application/json" }));
const early = saved("early-mls"), late = saved("late-mls"), over = (p: Page) => p.route("**/data/mls/current.json", r => r.fulfill({ json: { season: "2026" } }));
const start = async (p: Page, team: string) => { await p.goto("/?league=mls"); await p.getByRole("button", { name: team, exact: true }).click(); await expect(p.locator("#odds")).toContainText("%"); };
test("before the first game every part works", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await early(page); await page.setViewportSize({ width: 360, height: 760 }); await start(page, "Portland");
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
  await early(page); await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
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

test("a finished season shows how it ended, with nothing left to play for", async ({ page }) => {
  await over(page); await page.setViewportSize({ width: 360, height: 760 }); await start(page, "Portland");
  await expect(page.locator("#odds")).toHaveText("100%"); await expect(page.locator("#say")).toContainText("The 2026 regular season is over. Portland made the playoffs.");
  await page.getByLabel("Choose a team").selectOption("SD"); await expect(page.locator("#odds")).toHaveText("0%"); await expect(page.locator("#say")).toContainText("San Diego missed the playoffs.");
  await expect(page.getByText("The top 9 get in.")).toBeVisible(); await expect(page.getByRole("heading", { name: "What if" })).toHaveCount(0); await expect(page.getByText("running late")).toHaveCount(0);
  await expect(page.getByText("Final results of the 2026 regular season.")).toBeVisible();
  await page.getByRole("button", { name: "Previous day" }).click(); await page.getByRole("button", { name: "Back to the final day" }).click(); await expect(page.locator("#say")).toContainText("season is over");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("the latest result says where it was played", async ({ page }) => {
  await over(page); await start(page, "Portland"); const games = JSON.parse(readFileSync("public/data/mls/2026/season.json", "utf8")).games as { date: string; home: string; away: string }[], last = games.findLast(g => [g.home, g.away].includes("POR") && g.date < "2026-11-07")!;
  await page.getByRole("button", { name: "Previous day" }).click(); await expect(page.locator("#say")).toContainText(last.home === "POR" ? " at home. Odds" : " away. Odds");
  await late(page); await page.goto("/?league=mls&team=DAL"); await expect(page.locator("#say")).toHaveText(/^Oct 4: beat LA Galaxy (at home|away)\. /);
});
test("the result line never pushes the graph down while the season plays", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 }); await over(page);
  for (const [l, teams] of [["nhl", ["PHI", "STL", "ANA", "NYI", "WSH"]], ["mls", ["POR", "RBNY", "PHI", "DC"]]] as const) for (const t of teams) {
    await page.goto(`/?league=${l}&team=${t}`); await page.waitForSelector("#odds"); const slider = page.getByLabel("Day of the season"), last = Number(await slider.inputValue());
    const tall = await slider.evaluate(async (el, last) => { const out: string[] = []; for (let k = last - 1; k > 0; k--) { (el as HTMLInputElement).value = String(k); el.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => requestAnimationFrame(() => r(0))); const s = document.querySelector("#say")!; if (s.getBoundingClientRect().height > 52) out.push(s.textContent!); } return out; }, last);
    expect([t, tall]).toEqual([t, []]);
  }
});
