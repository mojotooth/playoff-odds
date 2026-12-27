import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const saved = (dir: string) => (p: Page) => p.route("**/data/nba/**", r => r.fulfill({ body: readFileSync(`tests/fixtures/${dir}/${r.request().url().split("/").at(-1)!.split("?")[0]}`), contentType: "application/json" }));
const late = saved("late-nba"), playIn = saved("playin-nba"), fits = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
const open = async (p: Page, team: string) => { await p.goto(`/?league=nba&team=${team}`); await p.waitForSelector("#odds"); };
test.use({ viewport: { width: 360, height: 780 } });
test("both numbers, and the small one never lower", async ({ page }) => {
  await late(page); await open(page, "MIA");
  const big = parseFloat((await page.locator("#odds").textContent())!), small = await page.locator("#least").textContent();
  expect(small).toMatch(/to reach at least the play-in|Clinched at least the play-in/); if (/^\d/.test(small!)) expect(parseFloat(small!)).toBeGreaterThanOrEqual(big);
  await page.getByLabel("Choose a team").selectOption("DET"); await expect(page.locator("#least")).toHaveText("Clinched a top-six place"); await expect(page.locator("#odds")).toHaveText("100%");
  await page.getByLabel("Choose a team").selectOption("WAS"); await expect(page.locator("#least")).toHaveText("Can't reach the play-in"); await expect(page.locator("#odds")).toHaveText("0%");
  await fits(page);
});
test("reaching the play-in is never called making the playoffs", async ({ page }) => {
  await late(page); await open(page, "ORL"); await expect(page.locator("#least")).toHaveText("Clinched at least the play-in"); await expect(page.locator("#odds")).not.toHaveText("100%");
  await expect(page.locator("#clinching")).toContainText("Orlando has clinched at least the play-in."); await expect(page.locator("#clinching")).not.toContainText("has clinched a playoff place");
  await page.getByText("League standings").click(); await expect(page.locator("#standings .cut")).toHaveCount(2); await fits(page);
});
test("what if: winners only, no overtime, and a link that comes back", async ({ page }) => {
  await late(page); await open(page, "ORL"); await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.locator(".game .side").first().click(); await expect(page.locator("#then")).toContainText("%"); await fits(page);
  const pick = JSON.parse(readFileSync("tests/fixtures/late-nba/season.json", "utf8")).games.find((g: { outcome?: string; home: string }) => !g.outcome && g.home === "CHI").id;
  await page.goto(`/?league=nba&team=ORL&season=2025-26&picks=${pick}_A`); await expect(page.locator(".picked li")).toHaveCount(1);
});
test("the small line and the result never move the graph", async ({ page }) => {
  test.setTimeout(90000); await late(page);
  for (const t of ["ORL", "OKC", "GSW", "WAS"]) { await open(page, t); const tops = await page.getByLabel("Day of the season").evaluate(async el => { const out = new Set<number>(), i = el as HTMLInputElement; for (let k = Number(i.max) - 1; k > 0; k -= 2) { i.value = String(k); i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => requestAnimationFrame(() => r(0))); out.add(Math.round(document.querySelector(".rink")!.getBoundingClientRect().top + scrollY)); } return [...out]; }); expect([t, tops.length]).toEqual([t, 1]); }
});
test("the play-in days", async ({ page }) => {
  await playIn(page); await open(page, "MIA"); await expect(page.locator("#odds")).toHaveText("0%"); await expect(page.locator("#least")).toHaveText("Lost in the play-in"); await expect(page.locator("#say")).toContainText("lost to Charlotte away in the play-in");
  await page.getByLabel("Choose a team").selectOption("ORL"); await expect(page.locator("#least")).toHaveText("In the play-in"); await expect(page.locator("#clinching")).toContainText("Orlando beats Philadelphia"); await expect(page.locator("#root-for")).toContainText("Orlando over Philadelphia");
  await expect(page.getByText("The play-in decides the last two places in the East.")).toBeVisible(); await fits(page);
});
test("looking back at the play-in days, nobody is given a top-six place they didn't have", async ({ page }) => {
  await saved("over-nba")(page);
  for (const [team, back] of [["POR", ["Got in through the play-in", "Got in through the play-in", "Got in through the play-in", "Got in through the play-in", "In the play-in"]], ["MIA", ["Lost in the play-in", "Lost in the play-in", "Lost in the play-in", "Lost in the play-in", "In the play-in"]], ["DET", Array(5).fill("Finished in the top six")], ["WAS", Array(5).fill("Finished outside the top ten")]] as const) {
    await open(page, team);
    for (const [i, text] of back.entries()) { if (i) await page.getByRole("button", { name: "Previous day" }).click(); expect([team, i, await page.locator("#least").textContent()]).toEqual([team, i, text]); }
  }
});
test("settled places read as settled, and a play-in team waits for its opponent", async ({ page }) => {
  const spot = (n: string) => page.locator(".row", { hasText: n }).locator("b");
  await late(page); await open(page, "DET"); await expect(spot("Top six, straight in")).toHaveText("100%"); await expect(spot("Lands in the play-in")).toHaveText("0%");
  await page.unrouteAll(); await playIn(page); await open(page, "CHA"); await expect(page.getByText("The next play-in game isn't set yet.")).toBeVisible();
});
