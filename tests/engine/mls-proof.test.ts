import { expect, test } from "vitest";
import { mlsFinishStatus, mlsStatus, type Goal } from "../../src/engine/mls/proof.ts";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import type { Game } from "../../src/engine/types.ts";
import { mlsEnds, mlsSample, mlsSmall } from "../mls-sample.ts";
const GOALS: Goal[] = ["playoffs", "host", "first", "shield"];
test("never wrong: compared with every result and lopsided scores", () => {
  let provable = 0, proven = 0;
  for (let k = 0; k < 330; k++) {
    const left = k < 320 ? 1 + k % 4 : 5, { rules, games } = mlsSmall(k + 1, left, { places: 1 + k % 4, two: k % 3 === 0 }), teams = mlsTeams(rules);
    const seen = new Map(teams.map(t => [t, GOALS.map(() => 0)]));
    mlsEnds(games, done => { const f = mlsFinish(rules, mlsRecords(rules, done)); for (const t of teams) { const x = f.get(t)!, s = seen.get(t)!; GOALS.forEach((g, i) => { const y = mlsFinishStatus(rules, x, g); s[i] |= y === "clinched" ? 1 : y === "eliminated" ? 2 : 3; }); } });
    for (const t of teams) GOALS.forEach((goal, i) => {
      const s = mlsStatus(rules, games, t, goal), truth = seen.get(t)![i];
      if (s !== "open") expect([k, t, goal, s, truth]).toEqual([k, t, goal, s, s === "clinched" ? 1 : 2]);
      if (truth < 3) { provable++; if (s !== "open") proven++; }
    });
  }
  console.log(`MLS: proved ${proven} of ${provable} settled cases`);
  expect(proven / provable).toBeGreaterThan(0.85);
}, 200000);
test("two rivals who meet can't both win", () => {
  const rules = { season: "x", places: 2, hosts: 1, conferences: { N: ["A", "B", "C"], S: ["Y", "Z"] } }, g = (home: string, away: string, h?: number, a?: number): Game => ({ id: `${home}${away}${Math.random()}`, date: "2027-04-01", home, away, ...(h === undefined ? {} : { homeGoals: h, awayGoals: a, outcome: h > a! ? "H" as const : h < a! ? "A" as const : "D" as const }) });
  const games = [g("A", "Y", 1, 0), g("A", "Z", 1, 1), g("B", "Y", 2, 2), g("Z", "B", 0, 0), g("C", "Z", 1, 1), g("Y", "C", 1, 1), g("B", "C")]; // A 4, B 2, C 2
  expect(mlsStatus(rules, games, "A")).toBe("clinched");
});
test("a whole league is quick, early and late", () => {
  const r = MLS_RULES["2027"];
  for (const p of [0, 0.3, 0.6, 0.8, 0.9]) { const games = mlsSample(r, 4, p), t = performance.now(); let n = 0; for (const x of mlsTeams(r)) for (const goal of GOALS) if (mlsStatus(r, games, x, goal) !== "open") n++; const ms = performance.now() - t; console.log(`MLS ${p * 100}% played: ${n} settled, ${ms.toFixed(0)} ms`); expect(ms).toBeLessThan(6000); if (!p) expect(n).toBe(0); }
}, 60000);
