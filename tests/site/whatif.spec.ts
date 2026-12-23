import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
const start = async (p: Page, team = "Anaheim") => { await p.goto("/"); await p.getByRole("button", { name: team, exact: true }).click(); };
const late = (p: Page) => p.route("**/data/nhl/**", r => r.fulfill({ body: readFileSync(`tests/fixtures/late/${r.request().url().split("/").at(-1)!.split("?")[0]}`), contentType: "application/json" }));
const num = async (p: Page) => { await expect(p.locator("#then")).toContainText("%", { timeout: 15000 }); return parseFloat((await p.locator("#then").textContent())!.replace(/[<>]/, "")); };

test("winning helps, and answers within 3 seconds on a slow phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await start(page);
  await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const w = page.getByRole("region", { name: "What if" }), before = parseFloat((await page.locator("#odds").textContent())!);
  await w.getByLabel("Only Anaheim").check();
  const t = Date.now(); await w.getByRole("button", { name: "Anaheim", exact: true }).first().click(); await num(page); console.log("answered in", Date.now() - t, "ms");
  expect(Date.now() - t).toBeLessThan(3000);
  for (let i = 1; i < 5; i++) await w.getByRole("button", { name: "Anaheim", exact: true }).nth(i).click();
  await expect(w.getByText("5 picks")).toBeVisible(); expect(await num(page)).toBeGreaterThan(before + 10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await w.getByRole("button", { name: "Clear" }).click(); await expect(w.getByText("No picks yet.")).toBeVisible();
});
test("a link opens the same picks, and real results win", async ({ page }) => {
  await start(page); const s = await (await page.request.get("/data/nhl/2026-27/season.json")).json(), open = s.games.filter((g: any) => !g.outcome), done = s.games.find((g: any) => g.outcome);
  await page.goto(`/?team=BOS&picks=${open[0].id}_H.${open[1].id}_AO.${done.id}_A.junk`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Boston");
  await expect(page.getByText("2 picks")).toBeVisible();
  await expect(page.getByText("1 of the games in this link has been played. Real results are used.")).toBeVisible(); await num(page);
});
test("April: scenarios, finishes and a clinch by picking", async ({ page }) => {
  await late(page); await start(page, "Philadelphia");
  await expect(page.getByText("Philadelphia clinches if any one of these happens")).toBeVisible();
  await expect(page.getByText("Clinches", { exact: true })).toBeVisible();
  await expect(page.getByText("262,144 possible finishes")).toBeVisible();
  await expect(page.getByText("gets in 229,376, misses 32,768")).toBeVisible();
  const w = page.getByRole("region", { name: "What if" }); await w.getByLabel("Only Philadelphia").check(); await w.getByRole("button", { name: "Philadelphia", exact: true }).first().click();
  await expect(page.locator("#then")).toHaveText("100%", { timeout: 15000 });
});
test("April: settled teams say so", async ({ page }) => {
  await late(page); await start(page, "Carolina"); await expect(page.getByText("Carolina has clinched a playoff place.")).toBeVisible();
  await expect(page.locator("#odds")).toHaveText("100%");
  await page.getByLabel("Choose a team").selectOption("VAN"); await expect(page.getByText("Vancouver is out of the playoffs.")).toBeVisible();
});
test("every pick is listed and removable, whichever team is followed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/?team=ANA&picks=COL-ANA-1_H.TOR-ANA-1_HO"); await num(page);
  const list = page.getByRole("list", { name: "Your picks" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).toContainText("Anaheim beats Toronto in overtime");
  await page.getByLabel("Choose a team").selectOption("CBJ");
  const w = page.getByRole("region", { name: "What if" }); await w.getByLabel("Only Columbus").check();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(page.locator(".new").first()).toContainText("Columbus");
  await list.getByRole("button", { name: "Remove Anaheim beats Colorado" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1); await expect(w.getByText("1 pick", { exact: true })).toBeVisible();
  await list.getByRole("button").click(); await expect(w.getByText("No picks yet.")).toBeVisible();
});
