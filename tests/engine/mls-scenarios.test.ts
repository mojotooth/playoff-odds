import { expect, test } from "vitest";
import { allowed, covers, type Condition } from "../../src/engine/conditions.ts";
import { mlsEnumerate, mlsFinishes, mlsGamesThatMatter, mlsScenarios } from "../../src/engine/mls/finishes.ts";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import { asOf } from "../../src/engine/record.ts";
import type { Game } from "../../src/engine/types.ts";
import { mlsEnds, mlsSmall } from "../mls-sample.ts";
import { mlsPast, MLS_PAST } from "../mls-past.ts";
const met = (set: Condition[], done: Game[]) => set.every(c => { const g = done.find(x => x.id === c.gameId)!; return allowed(c, g).includes(g.outcome!); });
const SHAPES = [{ places: 1 }, { places: 3 }, { places: 2, two: true }, { places: 4 }];
test("scenarios are true in every ending, and none is redundant", () => {
  let n = 0;
  for (let k = 0; k < 64; k++) {
    const left = 3 + k % 2, { rules, games } = mlsSmall(k + 500, left, SHAPES[k % 4], k % 3 ? 2 : left), all = mlsTeams(rules).flatMap(t => { const table = mlsEnumerate(rules, games, Object.keys(rules.conferences).find(c => rules.conferences[c].includes(t))!); return [undefined, table].map(x => ({ t, exact: !!x, s: mlsScenarios(rules, games, "2027-04-02", t, x) })); });
    for (const { s } of all) for (const l of [s.clinch, s.eliminate]) { n += l.length; for (const a of l) { expect(a.length).toBeGreaterThan(0); for (const b of l) if (a !== b) expect(covers(a, b)).toBe(false); } }
    mlsEnds(games, done => { const f = mlsFinish(rules, mlsRecords(rules, done)); for (const { t, exact, s } of all) { const x = f.get(t)!; for (const c of s.clinch) if (met(c, done) && !(x.in && !x.undecided)) throw new Error(`${k} ${t} exact=${exact} false clinch ${JSON.stringify(c)}`); for (const c of s.eliminate) if (met(c, done) && (x.in || x.undecided)) throw new Error(`${k} ${t} exact=${exact} false exit ${JSON.stringify(c)}`); } });
  }
  console.log(`MLS: ${n} scenario sets, all true`); expect(n).toBeGreaterThan(150);
}, 200000);
test("every finish matches brute force", () => {
  let checked = 0, unsure = 0, all = 0;
  for (let k = 0; k < 60; k++) {
    const { rules, games } = mlsSmall(k + 900, 2 + k % 4, SHAPES[k % 4]);
    for (const c of Object.keys(rules.conferences)) {
      const { games: play, open } = mlsGamesThatMatter(rules, games, c), f = mlsFinishes(rules, games, c), ids = games.filter(g => !g.outcome), seen = new Map(open.map(t => [t, new Map<string, number>()]));
      if (!open.length) continue;
      mlsEnds(games, (done, key) => { const small = [...key].filter((_, i) => play.includes(ids[i])).join(""), e = mlsFinish(rules, mlsRecords(rules, done)); for (const t of open) { const x = e.get(t)!, m = seen.get(t)!; m.set(small, (m.get(small) ?? 0) | (x.undecided ? 3 : x.in ? 1 : 2)); } });
      for (const t of open) {
        const v = [...seen.get(t)!.values()], got = f.teams![t], count = (x: number) => v.filter(y => y === x).length; checked++;
        expect(got.in + got.out + got.unclear).toBe(f.total);
        // Brute force only tries some scores, so it can look surer than it should; never the other way round.
        expect([k, t, got.in <= count(1), got.out <= count(2)]).toEqual([k, t, true, true]);
        unsure += count(1) - got.in + count(2) - got.out; all += f.total!;
      }
    }
  }
  console.log(`MLS: ${checked} team tables checked, ${(100 * unsure / all).toFixed(2)}% of finishes left open that needn't be`);
  expect(unsure / all).toBeLessThan(0.03);
}, 200000);
test("the last days of four real seasons include what really happened", () => {
  for (const season of MLS_PAST) {
    const p = mlsPast(season), rules = MLS_RULES[season], real = mlsFinish(rules, mlsRecords(rules, p.games)), days = [...new Set(p.games.map(g => g.date))];
    for (const c of Object.keys(rules.conferences)) for (const d of days.slice(-9, -1)) {
      const games = asOf(p.games, d), t0 = performance.now(), table = mlsEnumerate(rules, games, c), f = mlsFinishes(rules, games, c, table), ms = performance.now() - t0; expect(ms).toBeLessThan(60000);
      if (!table) { if (d === days.at(-2)) console.log(season, d, c, f.gamesThatMatter, "games, locked"); continue; }
      let code = 0; table.games.forEach((g, i) => { code += "HDA".indexOf(p.games.find(x => x.id === g.id)!.outcome!) * 3 ** i; });
      for (const [t, bits] of table.made) { const yes = bits[code >>> 5] >>> (code & 31) & 1, no = table.missed.get(t)![code >>> 5] >>> (code & 31) & 1; if (yes || no) expect([d, t, !!yes]).toEqual([d, t, real.get(t)!.in]); }
      console.log(season, d, c, f.gamesThatMatter, "games", f.total, Object.entries(f.teams!).map(([t, x]) => `${t} ${x.in}/${x.out}/${x.unclear}`).join(" "), `${ms.toFixed(0)} ms`);
    }
  }
}, 300000);

test("'can't clinch or be knocked out yet' is only said when it's true", () => {
  let quiet = 0, wrong = 0, loud = 0;
  for (let k = 0; k < 90; k++) {
    const left = 3 + k % 3, tonightN = 1 + k % left, { rules, games } = mlsSmall(k + 2000, left, SHAPES[k % 4], tonightN), open = games.filter(g => !g.outcome), nightLen = open.filter(g => g.date === "2027-04-02").length;
    const all = mlsTeams(rules).flatMap(t => [undefined, mlsEnumerate(rules, games, Object.keys(rules.conferences).find(c => rules.conferences[c].includes(t))!)].map(x => ({ t, s: mlsScenarios(rules, games, "2027-04-02", t, x) }))), byNight = new Map<string, Map<string, number>>();
    mlsEnds(games, (done, key) => { const f = mlsFinish(rules, mlsRecords(rules, done)), n = key.slice(0, nightLen) + done.filter(g => open.some(o => o.id === g.id)).slice(0, nightLen).map(g => g.homeGoals! - g.awayGoals!).join(), m = byNight.get(n) ?? byNight.set(n, new Map()).get(n)!; for (const t of mlsTeams(rules)) { const x = f.get(t)!; m.set(t, (m.get(t) ?? 0) | (x.undecided ? 3 : x.in ? 1 : 2)); } });
    for (const { t, s } of all) { const settles = [...byNight.values()].some(m => m.get(t)! < 3), already = [...byNight.values()].every(m => m.get(t) === [...byNight.values()][0].get(t)) && settles; if (s.quiet && settles && !already) wrong++; if (s.quiet) quiet++; else loud++; }
  }
  console.log(`MLS: said "can't" ${quiet} times, wrongly ${wrong}; left open ${loud}`); expect(wrong).toBe(0); expect(quiet).toBeGreaterThan(50);
}, 200000);
