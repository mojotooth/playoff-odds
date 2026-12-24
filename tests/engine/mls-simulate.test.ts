import { expect, test } from "vitest";
import { MLS_PARAMS as P } from "../../src/engine/mls/params.ts";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import { simulateMls, type MlsSimOptions } from "../../src/engine/mls/simulate.ts";
import type { Game } from "../../src/engine/types.ts";
import { mlsSample } from "../mls-sample.ts";
const rules = MLS_RULES["2027"], teams = mlsTeams(rules), blank = mlsSample(rules, 1, 0), mid = mlsSample(rules, 1, 0.5);
const go = (games: Game[], o: Partial<MlsSimOptions> = {}) => simulateMls({ rules, games, mode: "strength", params: P, runs: 4000, seed: 5, ...o });
test("same seed, same answer", () => expect(go(mid, { runs: 300 })).toEqual(go(mid, { runs: 300 })));
test("everyone starts at 8 in 15", () => { for (const mode of ["coin", "strength"] as const) for (const [t, v] of go(blank, { mode, runs: 8000 }).playoffs) expect([mode, t, Math.abs(v - 8 / 15) < 0.025]).toEqual([mode, t, true]); });
test("places, seeds and the Shield add up", () => {
  const r = go(mid, { runs: 500 }), sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  expect(sum(r.playoffs)).toBeCloseTo(16); expect(sum(r.host)).toBeCloseTo(8); expect(sum(r.shield)).toBeCloseTo(1);
  for (const t of teams) { expect(r.seeds.get(t)!.reduce((a, b) => a + b)).toBeCloseTo(1); expect([...r.byPoints.get(t)!.values()].reduce((s, x) => s + x.n, 0)).toBe(500); }
});
test("draws, home wins and goals look like the real thing", () => {
  // 2023 to 2025: 26% drawn, 45% home wins, 1.69 and 1.28 goals.
  const r = go(blank, { runs: 3000 }), avgPts = teams.reduce((s, t) => s + [...r.byPoints.get(t)!].reduce((a, [p, x]) => a + p * x.n, 0) / 3000, 0) / 30;
  expect(Math.abs((3 - avgPts / 7) - 0.263)).toBeLessThan(0.02); // each draw hands out one point fewer
});
test("one game for one place: three different answers", () => {
  const one = { season: "x", places: 1, hosts: 1, conferences: { C: ["A", "B"] } }, g = (id: string, home: string, away: string, h?: number, a?: number): Game => ({ id, date: id, home, away, ...(h === undefined ? {} : { homeGoals: h, awayGoals: a, outcome: h > a! ? "H" as const : h < a! ? "A" as const : "D" as const }) });
  const r = simulateMls({ rules: one, games: [g("2027-03-01", "A", "B", 3, 1), g("2027-03-08", "B", "A", 1, 0), g("2027-03-15", "A", "B")], mode: "coin", params: P, runs: 5000, seed: 1, swingDate: "2027-03-15" });
  expect(r.swings.get("A")![0].odds).toEqual([1, 1, 0]); // level on points and wins, A ahead on goals
  expect(r.own.get("2027-03-15")).toEqual({ home: [1, 1, 0], away: [1, 0, 0] });
});
test("fast path agrees with the full rules on finished seasons", () => {
  for (let s = 1; s <= 40; s++) { const games = mlsSample(rules, s, 1), f = mlsFinish(rules, mlsRecords(rules, games)), r = go(games, { runs: 1, seed: s }); for (const t of teams) if (f.get(t)!.seeds[0] === f.get(t)!.seeds[1]) expect([s, t, r.seeds.get(t)!.indexOf(1) + 1]).toEqual([s, t, f.get(t)!.seed]); }
});
test("a picked draw counts, and picks don't change how good teams look", () => {
  const next = mid.filter(g => !g.outcome && (g.home === "ATL" || g.away === "ATL")), win = mid.map(g => next.includes(g) ? { ...g, outcome: g.home === "ATL" ? "H" as const : "A" as const } : g), draw = mid.map(g => next.includes(g) ? { ...g, outcome: "D" as const } : g);
  const [a, d, w] = [go(mid), go(draw), go(win)];
  expect(d.ratings).toEqual(a.ratings);
  const pts = (r: typeof a) => [...r.byPoints.get("ATL")!.keys()], now = mlsRecords(rules, mid).get("ATL")!.pts;
  expect([pts(d), pts(w)]).toEqual([[now + next.length], [now + 3 * next.length]]);
  expect(w.playoffs.get("ATL")!).toBeGreaterThan(d.playoffs.get("ATL")!);
});
test("10,000 runs stay quick", () => { const t = performance.now(); go(blank, { runs: 10000 }); const ms = performance.now() - t; console.log(`MLS 10,000 runs: ${ms.toFixed(0)} ms`); expect(ms).toBeLessThan(1500); });
