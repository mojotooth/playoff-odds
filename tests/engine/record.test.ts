import { expect, test } from "vitest";
import { records } from "../../src/engine/record.ts";
import type { Game, Outcome } from "../../src/engine/types.ts";
const one = (outcome?: Outcome, homeGoals = 3, awayGoals = 2): Game[] => [{ id: "1", date: "2026-10-01", home: "X", away: "Y", outcome, homeGoals, awayGoals }];
const rec = (g: Game[]) => { const r = records(["X", "Y"], g); return [r.get("X")!, r.get("Y")!]; };
test("regulation home win", () => {
  const [x, y] = rec(one("H"));
  expect(x).toMatchObject({ gp: 1, w: 1, pts: 2, rw: 1, row: 1 });
  expect(y).toMatchObject({ gp: 1, l: 1, otl: 0, pts: 0 });
});
test("overtime home win", () => {
  const [x, y] = rec(one("HO"));
  expect(x).toMatchObject({ pts: 2, rw: 0, row: 1 });
  expect(y).toMatchObject({ pts: 1, l: 0, otl: 1 });
});
test("shootout away win", () => {
  const [x, y] = rec(one("AS", 2, 3));
  expect(y).toMatchObject({ pts: 2, w: 1, rw: 0, row: 0, gf: 3, ga: 2 });
  expect(x).toMatchObject({ pts: 1, otl: 1 });
});
test("unplayed game changes nothing", () => {
  const [x] = rec(one(undefined));
  expect(x).toEqual({ gp: 0, w: 0, l: 0, otl: 0, pts: 0, rw: 0, row: 0, gf: 0, ga: 0 });
});
test("an overtime loss with the goalie pulled earns nothing", () => {
  const [x, y] = rec([{ ...one("AO", 1, 2)[0], lostPoint: true }]);
  expect(x).toMatchObject({ pts: 0, l: 1, otl: 0 });
  expect(y).toMatchObject({ pts: 2, row: 1, rw: 0 });
});
