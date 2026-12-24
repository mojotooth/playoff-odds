import { expect, test } from "vitest";
import { parseEspnDay } from "../../src/data/espn.ts";
import { reconcileMls, withIds, type TableRow } from "../../src/data/season.ts";
import { mlsRecords, mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import type { Game } from "../../src/engine/types.ts";
import { mlsSample } from "../mls-sample.ts";
const rules = MLS_RULES["2027"], teams = new Set(mlsTeams(rules));
const event = (o: { h?: string; a?: string; hs?: string; as?: string; name?: string; completed?: boolean; detail?: string; slug?: string; date?: string } = {}) => ({ events: [{ id: "1", date: o.date ?? "2027-02-21T00:30Z", season: { type: 1, slug: o.slug ?? "sprint-season" }, status: { type: { name: o.name ?? "STATUS_FULL_TIME", completed: o.completed ?? true, detail: o.detail ?? "FT" } }, competitions: [{ competitors: [{ homeAway: "home", score: o.hs ?? "2", team: { abbreviation: o.h ?? "POR" } }, { homeAway: "away", score: o.as ?? "2", team: { abbreviation: o.a ?? "SJ" } }] }] }] });
const read = (o = {}) => parseEspnDay(event(o), teams, "soccer/usa.1");
test("wins, draws, and the eastern date", () => {
  expect(read()).toEqual([{ id: "1", date: "2027-02-20", home: "POR", away: "SJ", outcome: "D", homeGoals: 2, awayGoals: 2 }]);
  expect([read({ hs: "3" })[0].outcome, read({ hs: "0" })[0].outcome, read({ hs: "0", as: "0" })[0].outcome]).toEqual(["H", "A", "D"]);
});
test("playoffs and all-star games are left out; postponed and abandoned ones wait", () => {
  expect(read({ slug: "round-one" })).toEqual([]); expect(read({ a: "LMX" })).toEqual([]);
  for (const name of ["STATUS_POSTPONED", "STATUS_ABANDONED"]) expect(read({ name, completed: false })[0]).toMatchObject({ tbd: true });
  expect(read({ name: "STATUS_FIRST_HALF", completed: false })[0].outcome).toBeUndefined();
});
test("an unknown ending names the game", () => { expect(() => read({ name: "STATUS_FINAL_PEN", detail: "FT-Pens" })).toThrow(/SJ at POR.*FT-Pens/); });
const games = withIds(mlsSample(rules, 4, 0.5)), table = (g: Game[], cut: Record<string, number> = {}): TableRow[] => [...mlsRecords(rules, g, cut)].map(([team, r]) => ({ team, gp: r.gp, pts: r.pts, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, deducted: cut[team] ?? 0 }));
test("agreement, a wrong score, a missing game and a deduction", () => {
  expect(reconcileMls(rules, games, table(games))).toMatchObject({ ok: true, source: "espn" });
  const wrong = games.map((g, i) => i === 3 ? { ...g, homeGoals: g.homeGoals! + 1 } : g), c = reconcileMls(rules, wrong, table(games));
  expect(!c.ok && c.problems.join()).toContain(games[3].home);
  expect(reconcileMls(rules, games.slice(0, -1), table(games)).ok).toBe(false);
  expect(reconcileMls(rules, games, table(games, { SEA: 3 }))).toMatchObject({ ok: true, deductions: { SEA: 3 } });
  expect(reconcileMls(rules, null, []).ok).toBe(false);
});
