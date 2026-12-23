import { expect, test } from "vitest";
import { finish, headToHead, NHL_RULES, rank } from "../../src/engine/rules/nhl.ts";
import type { Game, Outcome, Rec } from "../../src/engine/types.ts";
const R = (o: Partial<Rec> = {}): Rec => ({ gp: 82, w: 40, l: 30, otl: 12, pts: 92, rw: 30, row: 36, gf: 250, ga: 240, ...o });
const G = (id: number, home: string, away: string, outcome?: Outcome): Game => ({ id: String(id), date: `2026-10-${String(id).padStart(2, "0")}`, home, away, outcome });
const two = (x: Partial<Rec>, y: Partial<Rec>, g: Game[] = []) => rank(["X", "Y"], new Map([["X", R(x)], ["Y", R(y)]]), g);
test.each([
  ["points", { pts: 90 }, { pts: 91 }],
  ["fewer games played", { gp: 82 }, { gp: 81 }],
  ["regulation wins", { rw: 29 }, { rw: 30 }],
  ["regulation and overtime wins", { row: 35 }, { row: 36 }],
  ["total wins", { w: 39 }, { w: 40 }],
  ["goal difference", { ga: 241 }, {}],
  ["goals for", { gf: 249, ga: 239 }, {}],
])("%s breaks the tie", (_n, x, y) => {
  const r = two(x, y);
  expect(r.order).toEqual(["Y", "X"]);
  expect(r.undecided.size).toBe(0);
});
test("head-to-head outranks goal difference", () => {
  expect(two({ gf: 300 }, {}, [G(1, "X", "Y", "A"), G(2, "Y", "X", "H")]).order).toEqual(["Y", "X"]);
});
test("odd-game rule drops the first game in the city with the extra one", () => {
  const g = [G(1, "X", "Y", "H"), G(2, "Y", "X", "H"), G(3, "X", "Y", "AO")];
  const h = headToHead(["X", "Y"], g);
  expect([h.get("X"), h.get("Y")]).toEqual([1, 4]);
});
test("three tied teams use share of available points", () => {
  const g = [G(1, "X", "Y", "H"), G(2, "Y", "X", "A"), G(3, "X", "Z", "A"), G(4, "Z", "X", "H"), G(5, "Y", "Z", "H"), G(6, "Z", "Y", "A"), G(7, "Y", "Z", "A"), G(8, "Z", "Y", "HO")];
  const h = headToHead(["X", "Y", "Z"], g);
  expect(h.get("X")).toBeCloseTo(4 / 8);
  expect(h.get("Y")).toBeCloseTo(5 / 12);
  expect(h.get("Z")).toBeCloseTo(8 / 12);
});
test("level through goals for is undecided", () => {
  expect([...two({}, {}).undecided].sort()).toEqual(["X", "Y"]);
});
test("96-point division third gets in, 98-point fifth misses", () => {
  const rules = NHL_RULES["2026-27"], recs = new Map<string, Rec>();
  for (const c of Object.values(rules.conferences)) for (const d of Object.values(c)) d.forEach((t, i) => recs.set(t, R({ pts: 60 - i })));
  const [atl, met] = [rules.conferences.East.Atlantic, rules.conferences.East.Metropolitan];
  [120, 115, 110, 105, 100, 98].forEach((p, i) => recs.set(atl[i], R({ pts: p })));
  [104, 97, 96, 95].forEach((p, i) => recs.set(met[i], R({ pts: p })));
  const f = finish(rules, recs, []);
  expect(f.get(met[2])).toMatchObject({ in: true, spot: "D3" });
  expect(f.get(atl[4])).toMatchObject({ in: true, spot: "WC2" });
  expect(f.get(atl[5])).toMatchObject({ in: false, spot: "OUT", undecided: false });
  expect([...f.values()].filter(x => x.in)).toHaveLength(16);
});

test("an unbroken tie is only flagged when it decides something", () => {
  const rules = NHL_RULES["2026-27"], recs = new Map<string, Rec>(), [atl, met] = [rules.conferences.East.Atlantic, rules.conferences.East.Metropolitan];
  for (const c of Object.values(rules.conferences)) for (const d of Object.values(c)) d.forEach((t, i) => recs.set(t, R({ pts: 60 - i })));
  [120, 115, 110, 105, 98, 98, 50, 50].forEach((p, i) => recs.set(atl[i], R({ pts: p })));
  [104, 97, 96, 95].forEach((p, i) => recs.set(met[i], R({ pts: p })));
  const f = finish(rules, recs, []);
  expect([atl[4], atl[5]].map(t => f.get(t)!.undecided)).toEqual([true, true]);
  expect([atl[6], atl[7], atl[3]].map(t => f.get(t)!.undecided)).toEqual([false, false, false]);
  expect([...f.values()].filter(x => x.in)).toHaveLength(16);
});
