import { expect, test } from "vitest";
import { allowed, covers, type Condition } from "../../src/engine/conditions.ts";
import { enumerate, finishes, gamesThatMatter } from "../../src/engine/finishes.ts";
import { playoffStatus } from "../../src/engine/proof.ts";
import { records } from "../../src/engine/record.ts";
import { rng } from "../../src/engine/rng.ts";
import { allTeams, finish, NHL_RULES, type NhlRules } from "../../src/engine/rules/nhl.ts";
import { scenarios } from "../../src/engine/scenarios.ts";
import type { Game, Outcome } from "../../src/engine/types.ts";
import { asOf, past } from "../past.ts";
import { sampleSeason } from "../sample.ts";

const small = (divisionSpots: number, wildCards: number): NhlRules => ({ season: "x", divisionSpots, wildCards, conferences: { C: { N: ["A", "B", "C", "D"], S: ["E", "F", "G", "H"] } } });
/** 8 teams, 8 games each, the last `left` unplayed: some "tonight", the rest later. */
function league(seed: number, left: number, tonight: number) {
  const r = rng(seed), shuffle = <T,>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const all: Outcome[] = ["H", "H", "HO", "HS", "A", "A", "AO", "AS"], pairs = shuffle(Array.from({ length: 8 }, () => { const l = shuffle([..."ABCDEFGH"]); return [0, 2, 4, 6].map(i => [l[i], l[i + 1]]); }).flat());
  return pairs.map(([home, away], i): Game => { const o = i < 32 - left ? all[Math.floor(r() * 8)] : undefined, w = o?.[0] === "H"; return { id: `g${i}`, date: i < 32 - left ? "2026-10-01" : i < 32 - left + tonight ? "2026-10-02" : "2026-10-03", home, away, outcome: o, homeGoals: o && (w ? 2 : 1), awayGoals: o && (w ? 1 : 2) }; });
}
/** Every completion, by brute force, with goals unknown. */
function everyEnd(rules: NhlRules, games: Game[], see: (done: Game[], f: ReturnType<typeof finish>) => void, outs: Outcome[] = ["H", "HO", "HS", "A", "AO", "AS"]) {
  const open = games.filter(g => !g.outcome), rest = games.filter(g => g.outcome);
  for (let c = 0; c < outs.length ** open.length; c++) { let q = c; const done = open.map(g => { const o = outs[q % outs.length]; q = Math.floor(q / outs.length); return { ...g, outcome: o }; }); const all = [...rest, ...done]; see(done, finish(rules, records(allTeams(rules), all), all, false)); }
}
const met = (set: Condition[], done: Game[]) => set.every(c => { const g = done.find(x => x.id === c.gameId)!; return allowed(c, g).includes(g.outcome!.replace("S", "O") as Outcome); });

test("scenarios are true in every possible ending, and none is redundant", () => {
  let sets = 0, exact = 0;
  for (let k = 0; k < 60; k++) {
    const rules = [small(1, 0), small(1, 1), small(2, 1)][k % 3], games = league(k + 1, 4, 2 + k % 2), table = enumerate(rules, games, "C");
    const both = allTeams(rules).map(t => ({ t, plain: scenarios(rules, games, "2026-10-02", t), exact: scenarios(rules, games, "2026-10-02", t, table) }));
    everyEnd(rules, games, (done, f) => {
      for (const { t, plain, exact } of both) for (const s of [plain, exact]) {
        for (const c of s.clinch) if (met(c, done)) expect([k, t, c, f.get(t)!.in && !f.get(t)!.undecided]).toEqual([k, t, c, true]);
        for (const c of s.eliminate) if (met(c, done)) expect([k, t, c, f.get(t)!.in || f.get(t)!.undecided]).toEqual([k, t, c, false]);
      }
    });
    for (const { plain, exact: e } of both) for (const [p, x] of [[plain.clinch, e.clinch], [plain.eliminate, e.eliminate]]) {
      sets += p.length; exact += x.length;
      for (const l of [p, x]) for (const a of l) for (const b of l) if (a !== b) expect(covers(a, b)).toBe(false);
      for (const a of p) if (x.length) expect(x.some(b => covers(a, b))).toBe(true); // exact answers are never harder
    }
  }
  console.log(`${sets} proven sets, ${exact} exact`);
  expect(sets).toBeGreaterThan(40);
}, 120000);
test("a win clinches; a point needs help", () => {
  const rules: NhlRules = { season: "x", divisionSpots: 1, wildCards: 0, conferences: { C: { N: ["A", "B"] }, D: { S: ["Y", "Z"] } } };
  const g = (id: string, home: string, away: string, outcome?: Outcome): Game => ({ id, date: outcome ? "2026-10-01" : "2026-10-02", home, away, outcome, homeGoals: 1, awayGoals: 0 });
  // A 4 points, B 2, one game each tonight. Level on 4 could still go to goals.
  const games = [g("1", "A", "Y", "H"), g("2", "A", "Z", "HO"), g("3", "B", "Y", "HO"), g("4", "Z", "B", "H"), g("5", "A", "Z"), g("6", "B", "Y")];
  const s = scenarios(rules, games, "2026-10-02", "A");
  expect(s.clinch).toContainEqual([{ gameId: "5", team: "A", needs: "point" }]);
  expect(s.clinch).toContainEqual([{ gameId: "6", team: "Y", needs: "win" }]);
  expect(s.magic).toBe(1);
  expect(scenarios(rules, games, "2026-10-02", "B").eliminate).toContainEqual([{ gameId: "5", team: "A", needs: "point" }]);
});
test("nothing to clinch in October", () => {
  const r = NHL_RULES["2026-27"], games = sampleSeason(r, 2, 0.1), next = games.find(g => !g.outcome)!.date;
  for (const t of allTeams(r)) expect(scenarios(r, games, next, t)).toMatchObject({ clinch: [], eliminate: [] });
}, 60000);
test("every finish: totals match brute force", () => {
  for (let k = 0; k < 45; k++) {
    const rules = [small(1, 0), small(1, 1), small(2, 1)][k % 3], games = league(k + 100, 3 + k % 3, 3), f = finishes(rules, games, "C"), { games: play, open } = gamesThatMatter(rules, games, "C");
    if (!open.length) continue;
    // Settle the games left out in a random way: the answer must not depend on them.
    const r = rng(k), fixed = games.map(g => g.outcome || play.includes(g) ? g : { ...g, outcome: (["H", "HO", "HS", "A", "AO", "AS"] as Outcome[])[Math.floor(r() * 6)] });
    const seen = new Map(open.map(t => [t, new Map<string, number>()]));
    everyEnd(rules, fixed, (done, e) => { const key = done.map(g => g.outcome!.replace("S", "O")).join(); for (const t of open) { const x = e.get(t)!, m = seen.get(t)!; m.set(key, (m.get(key) ?? 0) | (x.undecided ? 3 : x.in ? 1 : 2)); } });
    for (const t of open) { const v = [...seen.get(t)!.values()], n = (x: number) => v.filter(y => y === x).length, got = f.teams![t]; expect([k, t, got.in, got.out, got.unclear]).toEqual([k, t, n(1), n(2), n(3)]); }
  }
}, 120000);
test("too many games stays locked", () => {
  const r = NHL_RULES["2026-27"], f = finishes(r, sampleSeason(r, 2, 0.95), "West");
  expect(f.teams).toBeUndefined();
  expect(f).toMatchObject({ unlocksAt: 10 });
  expect(f.gamesThatMatter).toBeGreaterThan(10);
});
test("the last days of 2025-26: the real finish is among those listed", () => {
  const p = past("2025-26"), rules = NHL_RULES["2025-26"], real = finish(rules, records(allTeams(rules), p.games), p.games), dates = [...new Set(p.games.map(g => g.date))];
  for (const conf of ["East", "West"]) for (const d of dates.slice(-9, -1)) {
    const games = asOf(p.games, d), t0 = performance.now(), table = enumerate(rules, games, conf), f = finishes(rules, games, conf, table), ms = performance.now() - t0;
    console.log(d, conf, `${f.gamesThatMatter} games`, f.total ?? "locked", f.teams ? Object.entries(f.teams).map(([t, x]) => `${t} ${x.in}/${x.out}/${x.unclear}`).join(" ") : "", `${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(60000);
    if (!table) continue;
    let code = 0; table.games.forEach((g, i) => { const o = p.games.find(x => x.id === g.id)!.outcome!.replace("S", "O"); code |= ["H", "HO", "AO", "A"].indexOf(o) << 2 * i; });
    for (const [t, bits] of table.made) { const yes = bits[code >>> 5] >>> (code & 31) & 1, no = table.missed.get(t)![code >>> 5] >>> (code & 31) & 1; if (yes || no) expect([d, t, !!yes]).toEqual([d, t, real.get(t)!.in]); }
    for (const t of Object.keys(f.teams!)) expect(playoffStatus(rules, games, t)).toBe("open");
  }
}, 200000);

test("hockey: 'can't clinch or be knocked out yet' is only said when it's true", () => {
  let quiet = 0, wrong = 0;
  for (let k = 0; k < 60; k++) {
    const rules = [small(1, 0), small(1, 1), small(2, 1)][k % 3], games = league(k + 700, 4, 1 + k % 4), table = enumerate(rules, games, "C"), byNight = new Map<string, Map<string, number>>();
    everyEnd(rules, games, (done, f) => { const n = done.filter(g => g.date === "2026-10-02").map(g => g.outcome).join(), m = byNight.get(n) ?? byNight.set(n, new Map()).get(n)!; for (const t of allTeams(rules)) { const x = f.get(t)!; m.set(t, (m.get(t) ?? 0) | (x.undecided ? 3 : x.in ? 1 : 2)); } });
    for (const t of allTeams(rules)) for (const s of [scenarios(rules, games, "2026-10-02", t), scenarios(rules, games, "2026-10-02", t, table)]) { const v = [...byNight.values()].map(m => m.get(t)!), already = v.every(x => x === v[0]) && v[0] < 3; if (s.quiet) { quiet++; if (!already && v.some(x => x < 3)) wrong++; } }
  }
  console.log(`said "can't" ${quiet} times, wrongly ${wrong}`); expect(wrong).toBe(0); expect(quiet).toBeGreaterThan(50);
}, 120000);
