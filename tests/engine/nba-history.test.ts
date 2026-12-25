import { expect, test } from "vitest";
import { nbaFinish, nbaRecords, NBA_RULES, playInState, regular } from "../../src/engine/nba/rules.ts";
import { NBA_PAST, nbaPast } from "../nba-past.ts";
test.each(NBA_PAST)("%s: records, order and play-in match the league", season => {
  const rules = NBA_RULES[season], { games, table } = nbaPast(season), recs = nbaRecords(rules, games), f = nbaFinish(rules, games), off: number[] = [];
  for (const r of table) { const x = recs.get(r.team)!; expect([r.team, x.w, x.l]).toEqual([r.team, r.w, r.l]); off.push(Math.abs(x.gf - x.ga - r.diff)); }
  console.log(season, 'point difference off by', off.filter(Boolean)); expect(Math.max(...off)).toBeLessThanOrEqual(3); // small scoring corrections reach only one of ESPN's pages
  expect(regular(games).length).toBe(1230);
  const wrong: string[] = [];
  for (const c of Object.values(rules.conferences)) {
    const order = Object.values(c).flat().sort((a, b) => f.get(a)!.place - f.get(b)!.place), s = playInState(order.slice(6, 10), games);
    expect(s.next).toEqual([]);
    const seeds = [...order.slice(0, 6), s.seven!, s.eight!];
    seeds.forEach((t, i) => { const r = table.find(r => r.team === t)!; if (r.seed !== i + 1) wrong.push(`${t} ${i + 1}, league ${r.seed}`); });
    order.slice(10).forEach((t, i) => { const r = table.find(r => r.team === t)!; if (r.seed !== i + 11) wrong.push(`${t} ${i + 11}, league ${r.seed}`); });
  }
  expect(wrong).toEqual([]);
});
