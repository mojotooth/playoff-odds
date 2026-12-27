import { expect, test } from "vitest";
import { fetchNbaTable, parseEspnDay, type NbaRow } from "../../src/data/espn.ts";
import { reconcileNba } from "../../src/data/season.ts";
import { nbaRecords, nbaTeams, NBA_RULES, regular } from "../../src/engine/nba/rules.ts";
import { asOf } from "../../src/engine/record.ts";
import type { Game } from "../../src/engine/types.ts";
import { nbaPast } from "../nba-past.ts";
const rules = NBA_RULES["2025-26"], teams = new Set(nbaTeams(rules));
const event = (o: { h?: string; a?: string; hs?: string; as?: string; name?: string; completed?: boolean; detail?: string; st?: number; date?: string; type?: string; note?: string } = {}) => ({ events: [{ id: "1", date: o.date ?? "2026-01-11T00:30Z", season: { type: o.st ?? 2 }, status: { type: { name: o.name ?? "STATUS_FINAL", completed: o.completed ?? true, detail: o.detail ?? "Final" } }, competitions: [{ type: { abbreviation: o.type ?? "STD" }, notes: o.note ? [{ headline: o.note }] : [], competitors: [{ homeAway: "home", score: o.hs ?? "110", team: { abbreviation: o.h ?? "GS" } }, { homeAway: "away", score: o.as ?? "101", team: { abbreviation: o.a ?? "UTAH" } }] }] }] });
const read = (o = {}) => parseEspnDay(event(o), teams, "basketball/nba");
test("results, codes and the eastern date; overtime is just a result", () => {
  expect(read()).toEqual([{ id: "1", date: "2026-01-10", home: "GSW", away: "UTA", outcome: "H", homeGoals: 110, awayGoals: 101 }]);
  expect(read({ hs: "99", as: "104", detail: "Final/3OT" })[0].outcome).toBe("A");
  expect(read({ completed: false, name: "STATUS_HALFTIME" })[0].outcome).toBeUndefined();
});
test("the Cup final, preseason, all-star and bracket games are left out; other Cup games count", () => {
  for (const o of [{ type: "CC" }, { note: "NBA Cup Championship" }, { note: "NBA In-Season Tournament Championship" }, { st: 1 }, { st: 3 }, { h: "STARS" }]) expect(read(o)).toEqual([]);
  expect(read({ note: "NBA Cup - Semifinals" })).toHaveLength(1);
});
test("play-in games are kept apart", () => { expect(read({ st: 5 })[0].playIn).toBe(true); });
test("a tied final is refused", () => { expect(() => read({ hs: "100", as: "100" })).toThrow(/UTA at GSW/); });
const all = nbaPast("2025-26").games, day = "2026-03-10", games = asOf(regular(all), day), table = (g: Game[]): NbaRow[] => [...nbaRecords(rules, g)].map(([team, r]) => ({ team, w: r.w, l: r.l, diff: r.gf - r.ga }));
test("agreement, small scoring corrections, and real mistakes", () => {
  const at = { today: "2026-03-11" }, ok = (g: Game[], t: NbaRow[]) => reconcileNba(rules, g, t, at);
  expect(ok(games, table(games))).toMatchObject({ ok: true, source: "espn", notes: [] });
  expect(ok(games, table(games).map(r => ({ ...r, diff: r.diff + 2 }))).ok).toBe(true); expect(ok(games, table(games).map(r => ({ ...r, diff: r.diff + 9 }))).ok).toBe(false);
  expect(ok(games.map((g, i) => i === 3 ? { ...g, outcome: g.outcome === "H" ? "A" as const : "H" as const } : g), table(games)).ok).toBe(false);
  expect(ok(games.slice(0, -1), table(games)).ok).toBe(false); expect(reconcileNba(rules, null, []).ok).toBe(false); expect(ok(games, []).ok).toBe(false);
});
test("standings one game behind on the night are fine, a day later they aren't", () => {
  const before = table(asOf(regular(all), "2026-03-09"));
  expect(reconcileNba(rules, games, before, { today: "2026-03-11" }).ok).toBe(true); expect(reconcileNba(rules, games, before, { today: "2026-03-14" }).ok).toBe(false);
});
test("play-in games come along but aren't checked against the standings", () => { const c = reconcileNba(rules, all, table(all), { today: "2026-04-20" }); expect(c.ok && c.games.filter(g => g.playIn).length).toBe(6); });
test("the standings asked for are always the regular season's", async () => {
  const asked: string[] = [], was = globalThis.fetch; globalThis.fetch = (async (u: string | URL) => { asked.push(String(u)); return new Response(JSON.stringify({ children: [] })); }) as typeof fetch;
  try { await fetchNbaTable("2026-27"); } finally { globalThis.fetch = was; }
  expect(asked[0]).toContain("season=2027"); expect(asked[0]).toContain("seasontype=2");
});
