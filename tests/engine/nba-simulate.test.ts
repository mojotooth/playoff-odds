import { expect, test } from "vitest";
import { NBA_PARAMS as P } from "../../src/engine/nba/params.ts";
import { nbaFinish, nbaTeams, NBA_RULES, regular } from "../../src/engine/nba/rules.ts";
import { simulateNba, type NbaSimOptions } from "../../src/engine/nba/simulate.ts";
import { asOf } from "../../src/engine/record.ts";
import type { Game } from "../../src/engine/types.ts";
import { nbaPast } from "../nba-past.ts";
import { nbaSample } from "../nba-sample.ts";
const rules = NBA_RULES["2025-26"], teams = nbaTeams(rules), blank = nbaSample(1, 0), mid = nbaSample(1, 0.5), real = nbaPast("2025-26").games;
const go = (games: Game[], o: Partial<NbaSimOptions> = {}) => simulateNba({ rules, games, mode: "strength", params: P, runs: 3000, seed: 5, ...o }), sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
test("same seed, same answer", () => expect(go(mid, { runs: 200 })).toEqual(go(mid, { runs: 200 })));
test("everyone starts at 8 in 15, and 10 in 15 for the play-in", () => { for (const mode of ["coin", "strength"] as const) { const r = go(blank, { mode, runs: 6000 }); for (const t of teams) expect([mode, t, Math.abs(r.playoffs.get(t)! - 8 / 15) < 0.03, Math.abs(r.atLeastPlayIn.get(t)! - 10 / 15) < 0.03]).toEqual([mode, t, true, true]); } });
test("places add up, and the play-in number is never lower", () => {
  const r = go(mid); expect(sum(r.playoffs)).toBeCloseTo(16); expect(sum(r.atLeastPlayIn)).toBeCloseTo(20); expect(sum(r.direct)).toBeCloseTo(12); expect(sum(r.best)).toBeCloseTo(1);
  for (const t of teams) { expect(r.atLeastPlayIn.get(t)!).toBeGreaterThanOrEqual(r.playoffs.get(t)!); expect(r.playoffs.get(t)!).toBeGreaterThanOrEqual(r.direct.get(t)!); expect(r.places.get(t)!.reduce((a, b) => a + b)).toBeCloseTo(1); }
});
test("a finished season gives the real places", () => { const g = regular(real), f = nbaFinish(rules, g), r = go(g, { runs: 40 }); for (const t of teams) expect([t, r.places.get(t)!.indexOf(1) + 1]).toEqual([t, f.get(t)!.place]); });
test("in the play-in days the number follows each result", () => {
  const days = [...new Set(real.filter(g => g.playIn).map(g => g.date))], at = (d: string) => go(asOf(real, d).filter(g => !g.playIn || g.outcome || g.date <= d), { runs: 2000 }).playoffs;
  const before = go(regular(real), { runs: 4000 }).playoffs, end = go(real, { runs: 50 }).playoffs;
  expect([...before.values()].filter(v => v > 0 && v < 1).length).toBe(8); expect(sum(end)).toBe(16); expect([...end.values()].every(v => v === 0 || v === 1)).toBe(true);
  // Miami lost its only play-in game on the first day.
  expect(before.get("MIA")!).toBeGreaterThan(0); expect(at(days[0]).get("MIA")).toBe(0);
});
test("a play-in game can be picked, and both sides see what it's worth", () => {
  const first = real.filter(g => g.playIn)[0], open = asOf(real, "2026-04-12").filter(g => !g.playIn || g.date <= "2026-04-15"), r = go(open, { swingDate: first.date });
  const o = r.own.get(first.id)!; expect(o.home[0]).toBeGreaterThan(o.home[1]); expect(r.swings.get(first.home)!.some(s => s.gameId === first.id && s.root === first.home)).toBe(true);
});
test("picks don't change how good teams look", () => { const i = mid.findIndex(g => !g.outcome), won = mid.map((g, k) => k === i ? { ...g, outcome: "H" as const } : g); expect(go(won).ratings).toEqual(go(mid).ratings); expect(go(won).playoffs.get(mid[i].home)!).toBeGreaterThan(go(mid).playoffs.get(mid[i].home)! - 0.01); });
test("quick enough", () => { const time = (g: Game[], runs: number) => { const t = performance.now(); go(g, { runs }); return performance.now() - t; }; const a = time(mid, 10000), b = time(blank, 50000); console.log(`NBA: 10,000 runs from mid-season ${a.toFixed(0)} ms; 50,000 from the start ${b.toFixed(0)} ms`); expect(a).toBeLessThan(3000); expect(b).toBeLessThan(20000); }, 60000);
