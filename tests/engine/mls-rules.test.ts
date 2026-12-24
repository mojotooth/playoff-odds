import { expect, test } from "vitest";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES, type MlsRules } from "../../src/engine/mls/rules.ts";
import type { Game } from "../../src/engine/types.ts";
import { mlsSample } from "../mls-sample.ts";
const g = (home: string, away: string, h?: number, a?: number): Game => ({ id: home + away + h + a, date: "2027-03-01", home, away, ...(h === undefined ? {} : { homeGoals: h, awayGoals: a, outcome: h > a! ? "H" : h < a! ? "A" : "D" }) });
const duo: MlsRules = { season: "x", places: 1, hosts: 1, conferences: { N: ["A", "B"], S: ["Y", "Z"] } };
const first = (games: Game[]) => { const f = mlsFinish(duo, mlsRecords(duo, games)); return [f.get("A")!, f.get("B")!].map(x => x.undecided ? "?" : x.in ? 1 : 0).join(""); };
test("three for a win, one each for a draw, and deductions", () => {
  const r = mlsRecords(duo, [g("A", "B", 2, 0), g("B", "A", 1, 1)], { B: 1 });
  expect(r.get("A")).toMatchObject({ gp: 2, w: 1, d: 1, l: 0, pts: 4, gf: 3, ga: 1 });
  expect(r.get("B")).toMatchObject({ gp: 2, w: 0, d: 1, l: 1, pts: 0 });
});
test.each([
  ["points", [g("A", "Y", 1, 0), g("B", "Y", 5, 5)], "10"],
  ["wins", [g("A", "Y", 1, 0), g("A", "Z", 0, 9), g("A", "Y", 0, 9), g("B", "Y", 1, 1), g("B", "Z", 1, 1), g("B", "Y", 1, 1)], "10"],
  ["goal difference", [g("A", "Y", 2, 0), g("B", "Y", 5, 4)], "10"],
  ["goals scored", [g("A", "Y", 3, 2), g("B", "Y", 1, 0)], "10"],
  ["nothing after goals scored", [g("A", "Y", 1, 0), g("B", "Y", 1, 0)], "??"],
])("%s", (_n, games, want) => expect(first(games as Game[])).toBe(want));
test("unknown scores only settle what any score would", () => {
  const w = (home: string, away: string, outcome: "H" | "D" | "A"): Game => ({ id: home + away, date: "2027-03-01", home, away, outcome });
  expect(first([w("A", "Y", "H"), g("B", "Y", 1, 0)])).toBe("??"); // A's win may be by more, or by one with fewer goals
  expect(first([w("A", "Y", "D"), w("A", "Z", "H"), g("B", "Y", 0, 0), g("B", "Z", 1, 0)])).toBe("??");
  expect(first([w("A", "Y", "D"), g("B", "Y", 3, 3)])).toBe("??");
  expect(first([g("A", "Y", 4, 0), w("A", "Z", "D"), g("B", "Y", 1, 0), g("B", "Z", 0, 0)])).toBe("10"); // a draw leaves goal difference alone
});
test("2027: eighth is in, ninth is out, and the Shield ranks everyone", () => {
  const r = MLS_RULES["2027"], games = mlsSample(r, 3, 1), f = mlsFinish(r, mlsRecords(r, games));
  for (const c of Object.values(r.conferences)) expect(c.filter(t => f.get(t)!.in).length).toBe(8);
  expect(mlsTeams(r).length).toBe(30);
  expect([...f.values()].map(x => x.shield).sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  for (const x of f.values()) expect(x.in).toBe(x.seed <= 8);
});
