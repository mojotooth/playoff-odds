import { expect, test } from "vitest";
import { allowed } from "../../src/engine/conditions.ts";
import { nbaEnumerate, nbaFinishes, nbaScenarios } from "../../src/engine/nba/finishes.ts";
import { nbaStatus } from "../../src/engine/nba/proof.ts";
import { nbaConference, nbaFinish, nbaTeams, NBA_RULES, regular, type NbaRules } from "../../src/engine/nba/rules.ts";
import { asOf } from "../../src/engine/record.ts";
import type { Game, Outcome } from "../../src/engine/types.ts";
import { NBA_PAST, nbaPast } from "../nba-past.ts";
import { tiny, tinyLeague } from "../nba-sample.ts";

const SHAPES = [[1, 3], [2, 4], [3, 5], [1, 2], [2, 3]];
/** Every ending, with each team's best and worst place in it. */
function* ends(rules: NbaRules, games: Game[]): Generator<[outs: Outcome[], f: ReturnType<typeof nbaFinish>]> {
  const open = games.filter(g => !g.outcome);
  for (let c = 0; c < 2 ** open.length; c++) { const outs = open.map((_, i): Outcome => c >>> i & 1 ? "A" : "H"), at = new Map(open.map((g, i) => [g.id, outs[i]])); yield [outs, nbaFinish(rules, games.map(g => at.has(g.id) ? { ...g, outcome: at.get(g.id)! } : g), false)]; }
}
test("never wrong: compared with every possible ending", () => {
  let claims = 0, provable = 0, tried = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const [a, b] = SHAPES[seed % 5], rules = tiny(a, b, seed % 2 === 0), games = tinyLeague(rules, seed, 1 + seed % 8), teams = nbaTeams(rules), seen = new Map(teams.map(t => [t, [0, 0]]));
    for (const [, f] of ends(rules, games)) { tried++; for (const t of teams) { const [lo, hi] = f.get(t)!.span, s = seen.get(t)!; [a, b].forEach((k, i) => { s[i] |= hi <= k ? 1 : lo > k ? 2 : 3; }); } }
    for (const t of teams) (["direct", "playIn"] as const).forEach((goal, i) => { const truth = seen.get(t)![i], s = nbaStatus(rules, games, t, goal); if (truth < 3) provable++; if (s !== "open") { claims++; expect([seed, t, goal, s]).toEqual([seed, t, goal, truth === 1 ? "clinched" : truth === 2 ? "eliminated" : "neither"]); } });
  }
  console.log(`NBA proof: ${tried} endings, ${claims} of ${provable} settled cases recognised, none wrong`); expect(claims / provable).toBeGreaterThan(0.7);
}, 300000);

test("every finish and every night's scenarios agree with brute force", () => {
  let sets = 0, quiet = 0, needless = 0, cells = 0;
  for (let seed = 1; seed <= 260; seed++) {
    const [a, b] = SHAPES[seed % 5], rules = tiny(a, b, seed % 2 === 0), left = 2 + seed % 6, games = tinyLeague(rules, seed + 5000, left, 1 + seed % left), open = games.filter(g => !g.outcome), all = [...ends(rules, games)];
    for (const conf of Object.keys(rules.conferences)) {
      const table = nbaEnumerate(rules, games, conf), teams = Object.values(rules.conferences[conf]).flat();
      if (table) for (const [goal, k] of [["direct", a], ["playIn", b]] as const) for (const t of table[goal].made.keys()) for (const [outs, f] of all) {
        const code = table[goal].games.reduce((c, g, i) => c | (outs[open.findIndex(o => o.id === g.id)] === "A" ? 1 << i : 0), 0), bit = (m: Map<string, Uint32Array>) => m.get(t)![code >>> 5] >>> (code & 31) & 1, [lo, hi] = f.get(t)!.span, truth = [hi <= k ? 1 : 0, lo > k ? 1 : 0], said = [bit(table[goal].made), bit(table[goal].missed)];
        cells++; if (said[0] > truth[0] || said[1] > truth[1]) expect([seed, t, goal, outs, said]).toEqual([seed, t, goal, outs, truth]); if (said[0] < truth[0] || said[1] < truth[1]) needless++;
      }
      for (const t of teams) for (const s of [nbaScenarios(rules, games, "2026-11-02", t), nbaScenarios(rules, games, "2026-11-02", t, table)]) {
        const good = (set: typeof s.clinch[number], ok: (lo: number, hi: number) => boolean) => { sets++; for (const [outs, f] of all) if (set.every(c => { const i = open.findIndex(g => g.id === c.gameId); return allowed(c, open[i]).includes(outs[i]); })) { const [lo, hi] = f.get(t)!.span; if (!ok(lo, hi)) return false; } return true; };
        for (const x of s.clinch) expect([seed, t, "clinch", good(x, (_, hi) => hi <= a)]).toEqual([seed, t, "clinch", true]);
        for (const x of s.playIn!.clinch) expect([seed, t, "play-in", good(x, (_, hi) => hi <= b)]).toEqual([seed, t, "play-in", true]);
        for (const x of s.eliminate) expect([seed, t, "out", good(x, lo => lo > b)]).toEqual([seed, t, "out", true]);
        if (s.quiet) { // no night may settle anything still open
          quiet++; const night = open.filter(g => g.date === "2026-11-02").length, by = new Map<string, number[]>();
          for (const [outs, f] of all) { const k = outs.slice(0, night).join(), m = by.get(k) ?? by.set(k, [0, 0]).get(k)!, [lo, hi] = f.get(t)!.span; [a, b].forEach((c, i) => { m[i] |= hi <= c ? 1 : lo > c ? 2 : 3; }); }
          const v = [...by.values()], already = (i: number) => v.every(m => m[i] === v[0][i] && m[i] < 3);
          if (!already(0) && v.some(m => m[0] === 1) || !already(1) && v.some(m => m[1] < 3)) expect([seed, t, "said nothing could happen"]).toBe("");
        }
      }
    }
  }
  console.log(`NBA lists: ${cells} finishes, ${needless} needlessly open; ${sets} sets, ${quiet} "can't" claims, none wrong`); expect(needless / cells).toBeLessThan(0.02);
}, 300000);

test("real seasons: no early call is ever wrong, and the final days are quick", () => {
  let calls = 0, late = 0, slow = 0;
  for (const season of NBA_PAST) {
    const rules = NBA_RULES[season], games = regular(nbaPast(season).games), f = nbaFinish(rules, games), days = [...new Set(games.map(g => g.date))].slice(-40);
    for (const d of days) { const state = asOf(games, d); for (const t of nbaTeams(rules)) for (const [goal, k] of [["direct", 6], ["playIn", 10]] as const) { const at = performance.now(), s = nbaStatus(rules, state, t, goal); slow = Math.max(slow, performance.now() - at); if (s !== "open") { calls++; expect([season, d, t, goal, s]).toEqual([season, d, t, goal, f.get(t)!.place <= k ? "clinched" : "eliminated"]); } } }
    for (const back of [3, 2, 1]) { const d = days.at(-1 - back)!, state = asOf(games, d), line: string[] = [];
      for (const c of Object.keys(rules.conferences)) { const at = performance.now(), table = nbaEnumerate(rules, state, c), e = nbaFinishes(rules, state, c, table), ms = performance.now() - at; line.push(`${c} ${e.gamesThatMatter} games ${e.total ? `${ms.toFixed(0)} ms, open ${Object.values(e.teams!).filter(x => x.unclear).length}` : "locked"}`); if (e.teams) for (const [t, x] of Object.entries(e.teams)) { const p = f.get(t)!.place; expect([season, d, t, p <= 6 ? x.in + x.unclear > 0 : p > 10 ? x.out + x.unclear > 0 : x.playIn!.count + x.unclear > 0]).toEqual([season, d, t, true]); if ([x.in, x.out].includes(e.total!) || x.in + x.playIn!.count === e.total) for (const goal of ["direct", "playIn"] as const) if (nbaStatus(rules, state, t, goal) === "open" && (goal === "direct" ? x.in === e.total : x.in + x.playIn!.count === e.total || x.out === e.total)) late++; } }
      console.log(season, d, line.join(" | ")); }
  }
  console.log(`${calls} calls, none wrong; ${late} cases where the full list knew before the quick proof; slowest ${slow.toFixed(0)} ms`);
}, 300000);

test("a team locked into the play-in is told so, and only when it's true", () => {
  const rules = NBA_RULES["2025-26"], games = regular(nbaPast("2025-26").games), state = asOf(games, "2026-04-11"), f = nbaFinish(rules, games);
  let locked = 0;
  for (const c of Object.keys(rules.conferences)) { const table = nbaEnumerate(rules, state, c); for (const t of Object.values(rules.conferences[c]).flat()) { const s = nbaScenarios(rules, state, "2026-04-12", t, table); if (s.playIn?.locked) { locked++; expect([t, f.get(t)!.place > 6 && f.get(t)!.place <= 10, s.clinch.length + s.eliminate.length + s.playIn.clinch.length]).toEqual([t, true, 0]); } } }
  expect(locked).toBeGreaterThan(3);
});
test("a place resting on a point difference the feeds could disagree about stays open", () => {
  let near = 0;
  for (let seed = 1; seed <= 6000; seed++) {
    const [a, b] = SHAPES[seed % 5], rules = tiny(a, b, seed % 2 === 0), games = tinyLeague(rules, seed, 0), i = seed % games.length, g = games[i], moved = games.map((x, k) => k === i ? { ...g, ...(g.outcome === "H" ? { homeGoals: g.homeGoals! + 3 } : { awayGoals: g.awayGoals! + 3 }) } : x);
    for (const t of nbaTeams(rules)) for (const goal of ["direct", "playIn"] as const) { const x = nbaStatus(rules, games, t, goal), y = nbaStatus(rules, moved, t, goal); if (x !== y) near++; if (x !== "open" && y !== "open") expect([seed, t, goal, x]).toEqual([seed, t, goal, y]); }
  }
  expect(near).toBeGreaterThan(0);
});
