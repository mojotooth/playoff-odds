import { expect, test } from "vitest";
import { records } from "../../src/engine/record.ts";
import { rng } from "../../src/engine/rng.ts";
import { allTeams, finish, NHL_RULES } from "../../src/engine/rules/nhl.ts";
import { simulate } from "../../src/engine/simulate.ts";
import { chances, type Params } from "../../src/engine/strength.ts";
import { OUTCOMES, type Game } from "../../src/engine/types.ts";
import { sampleSeason } from "../sample.ts";
const P: Params = { homeEdge: 0.15, scale: 0.45, shrinkGames: 25, gameSpread: 2.5, otRate: 0.22, soShare: 0.33 };
const rules = NHL_RULES["2026-27"], teams = allTeams(rules);
const blank = sampleSeason(rules, 1, 0), mid = sampleSeason(rules, 1, 0.5);
const go = (games: Game[], mode: "coin" | "strength", runs = 4000, extra = {}) => simulate({ rules, games, mode, params: P, runs, seed: 5, ...extra });

test("same seed, same answer", () => expect(go(mid, "strength", 500)).toEqual(go(mid, "strength", 500)));
test("outcome chances add to 1 and coin has no home edge", () => {
  const c = chances("coin", records(teams, mid), P)(mid[0]);
  expect(OUTCOMES.reduce((s, o) => s + c[o as "H"], 0)).toBeCloseTo(1);
  expect(c.H + c.HO + c.HS).toBeCloseTo(0.5);
});
test("everyone starts at 50%", () => {
  for (const mode of ["coin", "strength"] as const)
    for (const [, v] of go(blank, mode, 8000).playoffs) expect(Math.abs(v - 0.5)).toBeLessThan(0.025);
});
test("sixteen places are handed out every time", () => {
  const r = go(mid, "strength", 500);
  expect([...r.playoffs.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(16);
  expect([...r.bestRecord.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  for (const t of teams) expect([...r.byPoints.get(t)!.values()].reduce((s, x) => s + x.n, 0)).toBe(500);
});
test("one game for one place", () => {
  const small = { season: "x", divisionSpots: 1, wildCards: 0, conferences: { C: { D: ["X", "Y"] } } };
  const games: Game[] = [{ id: "1", date: "2026-10-01", home: "X", away: "Y", outcome: "H" }, { id: "2", date: "2026-10-02", home: "Y", away: "X", outcome: "H" }, { id: "3", date: "2026-10-03", home: "X", away: "Y" }];
  const r = simulate({ rules: small, games, mode: "coin", params: P, runs: 20000, seed: 1, swingDate: "2026-10-03" });
  expect(Math.abs(r.playoffs.get("X")! - 0.5)).toBeLessThan(0.012);
  expect(r.swings.get("X")![0]).toEqual({ gameId: "3", root: "X", ifWin: 1, ifLose: 0 });
  expect(r.own.get("3")).toEqual({ home: [1, 0], away: [1, 0] });
});
test("fast path agrees with the full rules on finished seasons", () => {
  for (let s = 1; s <= 40; s++) {
    const games = sampleSeason(rules, s, 1), f = finish(rules, records(teams, games), games), r = simulate({ rules, games, mode: "coin", params: P, runs: 1, seed: s });
    for (const t of teams) if (!f.get(t)!.undecided) expect([s, t, r.playoffs.get(t)]).toEqual([s, t, f.get(t)!.in ? 1 : 0]);
  }
});
test("10,000 runs from mid-season stay quick", () => {
  const t = performance.now(); go(mid, "strength", 10000); const ms = performance.now() - t;
  console.log(`10,000 runs: ${ms.toFixed(0)} ms`);
  expect(ms).toBeLessThan(1500);
});
test("random numbers are uniform enough", () => {
  const r = rng(3); let s = 0; for (let i = 0; i < 1e5; i++) { const v = r(); expect(v < 1 && v >= 0).toBe(true); s += v; }
  expect(Math.abs(s / 1e5 - 0.5)).toBeLessThan(0.005);
});

test("picks count in the standings but don't change how good teams look", () => {
  const next = mid.filter(g => !g.outcome && (g.home === "CAR" || g.away === "CAR")).slice(0, 20), ids = new Set(next.map(g => g.id));
  const picked = mid.map(g => ids.has(g.id) ? { ...g, outcome: (g.home === "CAR" ? "H" : "A") as "H" | "A" } : g);
  const a = simulate({ rules, games: mid, mode: "strength", params: P, runs: 1, seed: 1 }).ratings, b = simulate({ rules, games: picked, mode: "strength", params: P, runs: 1, seed: 1 }).ratings;
  expect(b).toEqual(a);
});
