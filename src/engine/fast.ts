import { records } from "./record.ts";
import { allTeams, countedMeetings, type NhlRules } from "./rules/nhl.ts";
import { OUTCOMES, type Game } from "./types.ts";

export const OUT = 5;
export const PT = 2 ** 21, RW = 2 ** 14, ROW = 2 ** 7;

/**
 * The tiebreakers of rules/nhl.ts on plain integers, for doing millions of seasons.
 * Callers fill `key` and `result`, then `place` a conference. `last` orders teams that
 * head-to-head can't separate.
 */
export function fastLeague(rules: NhlRules, games: Game[], last: (tied: number[]) => (a: number, b: number) => number) {
  const teams = allTeams(rules), T = teams.length, id = new Map(teams.map((t, i) => [t, i]));
  const recs = records(teams, games), start = teams.map(t => recs.get(t)!), at = new Map(games.map((g, i) => [g, i]));
  const result = Uint8Array.from(games, g => g.outcome ? OUTCOMES.indexOf(g.outcome) : 0), forfeited = Uint8Array.from(games, g => g.lostPoint ? 1 : 0);

  // One sortable number per team: points, regulation wins, ROW, wins. Seven bits is enough for up to 127 games.
  const base = Float64Array.from(start, r => r.pts * PT + r.rw * RW + r.row * ROW + r.w), key = new Float64Array(T);
  const winAdd = [2 * PT + RW + ROW + 1, 2 * PT + ROW + 1, 2 * PT + 1];

  const meetings = new Map<number, Int32Array>();
  const meet = (a: number, b: number) => {
    const k = a < b ? a * T + b : b * T + a;
    let m = meetings.get(k);
    if (!m) meetings.set(k, m = Int32Array.from(countedMeetings(teams[a], teams[b], games), g => at.get(g)! * 2 + (id.get(g.home) === Math.min(a, b) ? 1 : 0)));
    return m;
  };
  const breakTie = (tied: number[]): number[] => {
    const share = new Map<number, number>();
    for (const a of tied) {
      let p = 0, n = 0;
      for (const b of tied) if (a !== b) for (const m of meet(a, b)) {
        const o = result[m >> 1], aHome = ((m & 1) === 1) === (a < b), won = (o < 3) === aHome;
        n++; p += won ? 2 : o % 3 && !forfeited[m >> 1] ? 1 : 0;
      }
      share.set(a, tied.length === 2 ? p : n ? p / n : 0);
    }
    const then = last(tied);
    return tied.sort((a, b) => share.get(b)! - share.get(a)! || then(a, b));
  };
  const order = (list: number[]): number[] => {
    list.sort((a, b) => key[b] - key[a]);
    for (let i = 0; i < list.length; i++) {
      let j = i + 1;
      while (j < list.length && key[list[j]] === key[list[i]]) j++;
      if (j - i > 1) list.splice(i, j - i, ...breakTie(list.slice(i, j)));
      i = j - 1;
    }
    return list;
  };

  const conf = Object.values(rules.conferences).map(c => Object.values(c).map(d => d.map(t => id.get(t)!)));
  const place = (c: number, spot: Uint8Array) => {
    const rest: number[] = [];
    for (const d of conf[c]) {
      const o = order([...d]);
      for (let i = 0; i < o.length; i++) if (i < rules.divisionSpots) spot[o[i]] = i; else rest.push(o[i]);
    }
    order(rest).forEach((t, i) => { spot[t] = i < rules.wildCards ? 3 + i : OUT; });
  };
  return { teams, T, id, recs, start, at, result, base, key, winAdd, breakTie, place, conferences: conf.length };
}
