import { expect, test } from "vitest";
import { nbaFinish, playInState, type NbaRules } from "../../src/engine/nba/rules.ts";
import type { Game } from "../../src/engine/types.ts";
const rules: NbaRules = { season: "x", start: "", end: "", direct: 2, playIn: 4, conferences: { E: { N: ["A", "B", "C"], S: ["D", "E", "F"] }, W: { X: ["P", "Q", "R"], Y: ["U", "V", "Z"] } } };
let n = 0;
/** "AB" means A beat B, by one unless said. */
const wins = (list: string, by = 1): Game[] => list.split(" ").filter(Boolean).map(x => ({ id: `g${++n}`, date: "2026-11-01", home: x[0], away: x[1], outcome: "H", homeGoals: 100 + by, awayGoals: 100 }));
/** Teams with no games get two losses, so they stay out of the ties. */
const full = (games: Game[]) => [...games, ...["A", "B", "C", "D", "E", "F"].filter(t => !games.some(g => g.home === t || g.away === t)).flatMap(t => wins(`P${t} V${t}`))];
const order = (games: Game[], margins = true) => { const f = nbaFinish(rules, full(games), margins); return ["A", "B", "C", "D", "E", "F"].sort((a, b) => f.get(a)!.place - f.get(b)!.place).join(""); };
const span = (games: Game[], t: string, margins = true) => nbaFinish(rules, full(games), margins).get(t)!.span;
test("two level: the season series comes first, even over a division winner", () => {
  // A and D are both 2-2 with A leading nobody: D won the series.
  const g = wins("DA AP AQ RA DP UD VD BP BQ BR PB"); // B 3-1 wins division N, A 2-2; D 2-2 wins S
  expect(order(g).indexOf("D")).toBeLessThan(order(g).indexOf("A"));
  const back = wins("AD AP QA RA DP DQ UD BU BV BZ PB"); // A 2-2 beat D 2-2; D wins its division, A doesn't
  expect(nbaFinish(rules, full(back)).get("D")!.divisionWinner).toBe(true); expect(order(back).indexOf("A")).toBeLessThan(order(back).indexOf("D"));
});
test("two level, series split: division winner, then conference record", () => {
  const g = wins("AD DA BP BQ BR UB AP QA DP QD"); // A 2-2 behind B in N; D 2-2 wins S
  expect(order(g).indexOf("D")).toBeLessThan(order(g).indexOf("A"));
  const c = wins("BP BQ BR EP EQ ER AE PA DP ED DB QD AQ RA"); // neither wins a division; A 1-0 in conference then compare
  const f = nbaFinish(rules, full(c)); expect([f.get("A")!.divisionWinner, f.get("D")!.divisionWinner]).toEqual([false, false]); expect(order(c).indexOf("A")).toBeLessThan(order(c).indexOf("D"));
});
test("three level: a division winner goes first, and the other two start again with their own series", () => {
  // A, B (same division) and D all 2-2. D wins S. B beat A.
  const g = wins("CP CQ CR CU BA BP QB RB AP AQ RA DP DQ RD UD");
  expect(order(g).startsWith("CDBA")).toBe(true);
});
test("point difference comes last, and is left open when scores aren't known", () => {
  const g = [...wins("AP", 9), ...wins("DP", 2), ...wins("QA QD")];
  expect(order(g).indexOf("A")).toBeLessThan(order(g).indexOf("D")); expect(span(g, "A")[0]).toBe(span(g, "A")[1]);
  expect(span(g, "A", false)[0]).toBeLessThan(span(g, "A", false)[1]);
});
test("dead level needs a drawing", () => { const g = wins("AP DP QA QD"); expect(span(g, "A")).toEqual(span(g, "D")); expect(span(g, "A")[1] - span(g, "A")[0]).toBe(1); });
test("the play-in: all four ways through", () => {
  const p = (home: string, away: string, h: boolean): Game => ({ id: home + away, date: "2027-04-13", home, away, playIn: true, outcome: h ? "H" : "A" }), four = ["7", "8", "9", "0"];
  expect(playInState(four, [])).toEqual({ seven: null, eight: null, out: [], next: [["7", "8"], ["9", "0"]] });
  expect(playInState(four, [p("7", "8", true), p("9", "0", false)])).toEqual({ seven: "7", eight: null, out: ["9"], next: [["8", "0"]] });
  expect(playInState(four, [p("7", "8", false), p("9", "0", true), p("7", "9", true)])).toEqual({ seven: "8", eight: "7", out: ["0", "9"], next: [] });
  expect(playInState(four, [p("7", "8", true), p("9", "0", false), p("8", "0", false)])).toEqual({ seven: "7", eight: "0", out: ["9", "8"], next: [] });
});
