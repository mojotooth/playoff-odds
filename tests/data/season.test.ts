import { expect, test } from "vitest";
import type { Published } from "../../src/data/nhlApi.ts";
import { reconcile, withIds } from "../../src/data/season.ts";
import { records } from "../../src/engine/record.ts";
import { allTeams, NHL_RULES } from "../../src/engine/rules/nhl.ts";
import type { Game } from "../../src/engine/types.ts";
import { sampleSeason } from "../sample.ts";
const rules = NHL_RULES["2026-27"], teams = allTeams(rules), games = sampleSeason(rules, 4, 0.4);
const table = (g: Game[]): Published[] => [...records(teams, g)].map(([team, r]) => ({ team, ...r }));
const broken = games.map((g, i) => i === 5 ? { ...g, homeGoals: g.homeGoals! + 1 } : g);
test("agreement uses ESPN", () => expect(reconcile(games, games, table(games), teams)).toMatchObject({ ok: true, source: "espn", notes: [] }));
test("one wrong ESPN score falls back to the NHL and says why", () => {
  const c = reconcile(broken, games, table(games), teams);
  expect(c).toMatchObject({ ok: true, source: "nhl" });
  expect(c.ok && c.notes.join()).toContain(games[5].home);
});
test("both wrong names the teams", () => {
  const c = reconcile(broken, broken, table(games), teams);
  expect(c.ok).toBe(false);
  expect(!c.ok && c.problems.join()).toContain(games[5].home);
});
test("either feed can be down", () => {
  expect(reconcile(null, games, table(games), teams)).toMatchObject({ ok: true, source: "nhl" });
  expect(reconcile(games, null, table(games), teams)).toMatchObject({ ok: true, source: "espn" });
  expect(reconcile(null, null, table(games), teams).ok).toBe(false);
});
test("a missing game is caught", () => expect(reconcile(games.slice(0, -1), null, table(games), teams).ok).toBe(false));
test("a forfeited overtime point is found", () => {
  const i = games.findLastIndex(g => g.outcome === "AO"), real = games.map((g, k) => k === i ? { ...g, lostPoint: true as const } : g), c = reconcile(games, null, table(real), teams);
  expect(c.ok && c.games.filter(g => g.lostPoint).map(g => [g.date, g.home])).toEqual([[games[i].date, games[i].home]]);
});
test("a rescheduled game counts once, and ids don't depend on the feed", () => {
  const a = withIds(games), b = withIds([...games].reverse().map(g => ({ ...g, id: "x" + g.id })));
  expect(a.map(g => g.id)).toEqual(b.map(g => g.id));
  expect(new Set(a.map(g => g.id)).size).toBe(games.length);
});
