import { expect, test } from "vitest";
import type { Published } from "../../src/data/nhlApi.ts";
import { reconcile, withIds } from "../../src/data/season.ts";
import { records } from "../../src/engine/record.ts";
import { allTeams, NHL_RULES } from "../../src/engine/rules/nhl.ts";
import type { Game } from "../../src/engine/types.ts";
import { lastFullDay } from "../../src/job/build.ts";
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

// --- from the independent review
const cut = (g: Game[], i: number, d?: Partial<Game>) => d ? g.map((x, k) => k === i ? { ...x, ...d } : x) : g.filter((_, k) => k !== i);
const future = games.findIndex(g => !g.outcome), end = games.at(-1)!.date, now = games.findLast(g => g.outcome)!.date;
test("a postponed game waits without a date, and the site carries on", () => {
  const c = reconcile(cut(games, future, { tbd: true }), null, table(games), teams, { today: now });
  expect(c.ok && c.games.filter(g => g.tbd).map(g => [g.home, g.away, g.date])).toEqual([[games[future].home, games[future].away, end]]);
});
test("a game that vanishes from both feeds is kept from the last good schedule", () => {
  const c = reconcile(cut(games, future), cut(games, future), table(games), teams, { today: now, last: withIds(games) });
  expect(c.ok && c.games.length).toBe(games.length);
  expect(c.ok && c.games.filter(g => g.tbd).length).toBe(1);
});
test("a postponed entry left beside its new date counts once", () => {
  const c = reconcile([...games, { ...games[future], id: "old", tbd: true }], null, table(games), teams, { today: now });
  expect(c.ok && c.games.length).toBe(games.length);
  expect(c.ok && c.games.some(g => g.tbd)).toBe(false);
});
test("an old game that never got a result stops waiting for its date", () => {
  const i = 40, stuck = cut(games, i, { outcome: undefined, homeGoals: undefined, awayGoals: undefined }), c = reconcile(stuck, null, table(stuck), teams, { today: now });
  expect(c.ok && c.games.filter(g => g.tbd).length).toBe(1);
  expect(c.ok && lastFullDay(c.games, now)).toBe(lastFullDay(games, now)); // not held back to the stuck game
});
test("a known forfeited point stays with its game", () => {
  const i = games.findIndex(g => g.outcome === "AO"), real = cut(games, i, { lostPoint: true }), c = reconcile(games, null, table(real), teams, { today: now, last: withIds(real) });
  expect(c.ok && c.games.filter(g => g.lostPoint).map(g => [g.date, g.home, g.away])).toEqual([[games[i].date, games[i].home, games[i].away]]);
});
