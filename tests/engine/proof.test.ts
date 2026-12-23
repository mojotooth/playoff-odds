import { expect, test } from "vitest";
import { divisionStatus, playoffStatus, supposedStatus } from "../../src/engine/proof.ts";
import { records } from "../../src/engine/record.ts";
import { rng } from "../../src/engine/rng.ts";
import { allTeams, finish, NHL_RULES, type NhlRules } from "../../src/engine/rules/nhl.ts";
import type { Game, Outcome } from "../../src/engine/types.ts";
import { sampleSeason } from "../sample.ts";

const small = (divisionSpots: number, wildCards: number): NhlRules => ({ season: "x", divisionSpots, wildCards, conferences: { C: { N: ["A", "B", "C", "D"], S: ["E", "F", "G", "H"] } } });
let n = 0;
const g = (home: string, away: string, outcome?: Outcome): Game => ({ id: String(++n), date: "2026-10-01", home, away, outcome, homeGoals: outcome ? (outcome[0] === "H" ? 2 : 1) : undefined, awayGoals: outcome ? (outcome[0] === "H" ? 1 : 2) : undefined });
const line = (d: NhlRules["conferences"]) => d;
const duo: NhlRules = { season: "x", divisionSpots: 2, wildCards: 0, conferences: line({ C: { N: ["A", "B", "C"], S: ["X", "Y", "Z"] } }) };

test("rivals who play each other can't both take the last points", () => {
  // A 4 pts, done. B and C on 3, and only play each other: one of them finishes on 5, the other on at most 4.
  // C or B reaching 4 (an overtime loss) ties A but without A's regulation wins.
  const games = [g("A", "X", "H"), g("A", "Y", "H"), g("B", "X", "HO"), g("Y", "B", "HO"), g("C", "X", "HO"), g("Y", "C", "HO"), g("B", "C")];
  expect(playoffStatus(duo, games, "A")).toBe("clinched");
  // But someone wins that game and passes A, so first place is gone.
  expect(divisionStatus(duo, games, "A")).toBe("eliminated");
});
test("a tie that regulation wins already settle is clinched", () => {
  const solo = { ...duo, divisionSpots: 1 };
  // A 4 pts, 2 RW. B 2 pts, 0 RW, one game left: can reach 4 with 1 RW at most. C is out of reach.
  const games = [g("A", "X", "H"), g("A", "Y", "H"), g("B", "X", "HO"), g("B", "Z")];
  expect(playoffStatus(solo, games, "A")).toBe("clinched");
});
test("a tie resting on goal difference stays open", () => {
  const solo = { ...duo, divisionSpots: 1 };
  const games = [g("A", "X", "H"), g("A", "Y", "H"), g("B", "X", "H"), g("B", "Z")];
  expect(playoffStatus(solo, games, "A")).toBe("open");
});
test("start of season is open, end of season is settled", () => {
  const r = NHL_RULES["2026-27"], t0 = sampleSeason(r, 2, 0), t1 = sampleSeason(r, 2, 1);
  for (const t of allTeams(r)) expect(playoffStatus(r, t0, t)).toBe("open");
  const s = allTeams(r).map(t => playoffStatus(r, t1, t));
  expect(s.filter(x => x === "clinched").length).toBeLessThanOrEqual(16);
  expect(s.filter(x => x === "open").length).toBeLessThanOrEqual(4);
});
test("never wrong: compared with trying every result", () => {
  const r = rng(11), tally = { proven: 0, provable: 0 }, shapes = [[1, 0], [1, 1], [1, 2], [2, 1], [2, 0]];
  for (let k = 0; k < 320; k++) {
    const [d, w] = shapes[k % shapes.length], rules = small(d, w), teams = allTeams(rules), left = k < 310 ? 1 + Math.floor(r() * 5) : 7;
    const shuffle = <T,>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    // Half the leagues have an even schedule (as the real one does); the rest don't.
    const pairs = shuffle(Array.from({ length: 8 }, () => { const l = shuffle([...teams]); return [0, 2, 4, 6].map(i => k % 2 ? [l[i], l[i + 1]] : [l[0], l[1 + i]]); }).flat());
    const outs: Outcome[] = ["H", "HO", "A", "AO"], all: Outcome[] = ["H", "H", "HO", "HS", "A", "A", "AO", "AS"];
    const games = pairs.map(([h, a], i) => { return g(h, a, i < 32 - left ? all[Math.floor(r() * 8)] : undefined); });
    const always = new Map(teams.map(t => [t, true])), never = new Map(teams.map(t => [t, true])), firsts = new Map(teams.map(t => [t, true]));
    const open = games.slice(32 - left);
    for (let c = 0; c < 4 ** left; c++) {
      let q = c; for (const x of open) { x.outcome = outs[q % 4]; q >>= 2; }
      const f = finish(rules, records(teams, games), games);
      for (const t of teams) { const x = f.get(t)!; if (!x.in || x.undecided) always.set(t, false); if (x.in || x.undecided) never.set(t, false); if (x.spot !== "D1" || x.spotUndecided) firsts.set(t, false); }
    }
    for (const x of open) x.outcome = undefined;
    for (const t of teams) {
      const s = playoffStatus(rules, games, t);
      if (s === "clinched") expect([k, t, always.get(t)]).toEqual([k, t, true]);
      if (s === "eliminated") expect([k, t, never.get(t)]).toEqual([k, t, true]);
      if (divisionStatus(rules, games, t) === "clinched") expect([k, t, firsts.get(t)]).toEqual([k, t, true]);
      if (always.get(t) || never.get(t)) { if (k % 2 === 0) continue; tally.provable++; if (s !== "open") tally.proven++; }
    }
  }
  console.log(`proved ${tally.proven} of ${tally.provable} settled cases`);
  expect(tally.proven / tally.provable).toBeGreaterThan(0.85);
}, 120000);
test("a full league check is quick late in the season", () => {
  const r = NHL_RULES["2026-27"], games = sampleSeason(r, 3, 0.9), t = performance.now();
  for (const x of allTeams(r)) playoffStatus(r, games, x);
  const ms = performance.now() - t; console.log(`32 teams: ${ms.toFixed(0)} ms`);
  expect(ms).toBeLessThan(3000);
});

test("a picked overtime win isn't credited as one when a shootout would change the answer", () => {
  // From the review: with every game filled in, regulation-plus-overtime wins break the tie, and a shootout doesn't count as one.
  const r = rng(5), rules = small(1, 1), teams = allTeams(rules), so = (o: Outcome) => `${o[0]}S` as Outcome; let differed = 0;
  for (let k = 0; k < 1500; k++) {
    const all: Outcome[] = ["H", "HO", "HO", "HS", "A", "AO", "AO", "AS"];
    const games = Array.from({ length: 24 }, (_, i) => { const a = Math.floor(r() * 8), b = (a + 1 + Math.floor(r() * 7)) % 8; return g(teams[a], teams[b], all[Math.floor(r() * 8)]); });
    const picks = [22, 23], state = games.map((x, i) => picks.includes(i) ? { ...x, outcome: (["HO", "AO"] as Outcome[])[Math.floor(r() * 2)], homeGoals: undefined, awayGoals: undefined } : x);
    for (const t of teams) {
      const s = supposedStatus(rules, state, t), ends = [0, 1, 2, 3].map(v => { const e = state.map((x, i) => i >= 22 && v >> (i - 22) & 1 ? { ...x, outcome: so(x.outcome!) } : x); return finish(rules, records(teams, e), e, false).get(t)!; });
      const truth = ends.every(e => e.in && !e.undecided) ? "clinched" : ends.every(e => !e.in && !e.undecided) ? "eliminated" : "open";
      if (new Set(ends.map(e => `${e.in}${e.undecided}`)).size > 1) differed++;
      expect([k, t, s]).toEqual([k, t, truth]);
    }
  }
  expect(differed).toBeGreaterThan(0);
});
