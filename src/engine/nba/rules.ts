import type { Game, Rec, TeamId } from "../types.ts";

export interface NbaRules { season: string; start: string; end: string; /** Places that go straight in, and the last place that reaches the play-in. */ direct: number; playIn: number; conferences: Record<string, Record<string, TeamId[]>> }
/** `span` is the best and worst place the tiebreakers leave possible. It is wider than one place only when a drawing, or scores nobody knows, would decide. */
export interface NbaFinish { place: number; span: [number, number]; divisionWinner: boolean }

const CONFERENCES = {
  East: { Atlantic: ["BOS", "BKN", "NYK", "PHI", "TOR"], Central: ["CHI", "CLE", "DET", "IND", "MIL"], Southeast: ["ATL", "CHA", "MIA", "ORL", "WAS"] },
  West: { Northwest: ["DEN", "MIN", "OKC", "POR", "UTA"], Pacific: ["GSW", "LAC", "LAL", "PHX", "SAC"], Southwest: ["DAL", "HOU", "MEM", "NOP", "SAS"] },
};
const season = (name: string, start: string, end: string): [string, NbaRules] => [name, { season: name, start, end, direct: 6, playIn: 10, conferences: CONFERENCES }];
export const NBA_RULES: Record<string, NbaRules> = Object.fromEntries([
  season("2022-23", "2022-10-18", "2023-04-09"), season("2023-24", "2023-10-24", "2024-04-14"), season("2024-25", "2024-10-22", "2025-04-13"), season("2025-26", "2025-10-21", "2026-04-12"), season("2026-27", "2026-10-20", "2027-04-11"),
]);
export const nbaTeams = (r: NbaRules): TeamId[] => Object.values(r.conferences).flatMap(c => Object.values(c).flat());
export const nbaConference = (r: NbaRules, t: TeamId): TeamId[] => Object.values(r.conferences).map(c => Object.values(c).flat()).find(c => c.includes(t))!;
/** ESPN's game pages and its standings pick up scoring corrections separately, so point differences can be off by a few. */
export const DRIFT = 5;
/** Play-in games sit in the same list but never count in the standings. */
export const regular = (games: Game[]): Game[] => games.some(g => g.playIn) ? games.filter(g => !g.playIn) : games;

export function nbaRecords(rules: NbaRules, games: Game[]): Map<TeamId, Rec> {
  const out = new Map(nbaTeams(rules).map(t => [t, { gp: 0, w: 0, l: 0, otl: 0, pts: 0, rw: 0, row: 0, gf: 0, ga: 0 } as Rec]));
  for (const g of regular(games)) {
    if (!g.outcome) continue;
    const h = out.get(g.home), a = out.get(g.away);
    if (!h || !a) throw new Error(`Unknown team in game ${g.id}: ${g.away} at ${g.home}`);
    const [win, lose] = g.outcome === "H" ? [h, a] : [a, h], x = g.homeGoals ?? 0, y = g.awayGoals ?? 0;
    h.gp++; a.gp++; win.w++; win.pts++; lose.l++; // pts is wins, so shared code can rank by it
    h.gf += x; h.ga += y; a.gf += y; a.ga += x;
  }
  return out;
}

/**
 * The league's tiebreakers over a table of who beat whom: `beat[a * T + b]` is a's wins over b.
 * Everything but point difference comes from that table, so simulations, listings and final standings share this code.
 */
export type Winners = () => Uint8Array;
export function tiebreaker(rules: NbaRules, beat: Uint8Array, /** Point differences this close count as unsettled. */ slack = 0) {
  const teams = nbaTeams(rules), T = teams.length, id = new Map(teams.map((t, i) => [t, i]));
  const conferences = Object.values(rules.conferences).map(c => Object.values(c).flat().map(t => id.get(t)!)), divisions = Object.values(rules.conferences).map(c => Object.values(c).map(d => d.map(t => id.get(t)!)));
  const confOf = new Uint8Array(T), divOf = new Uint8Array(T);
  let n = 0;
  divisions.forEach((c, i) => c.forEach(d => { d.forEach(t => { confOf[t] = i; divOf[t] = n; }); n++; }));
  const rate = new Float64Array(T), eligible: number[][] = conferences.map(() => []), fresh = new Uint8Array(conferences.length), vague = new Uint8Array(conferences.length), val = new Float64Array(T);
  const against = (t: number, others: number[]) => { let w = 0, l = 0; for (const o of others) { w += beat[t * T + o]; l += beat[o * T + t]; } return w + l ? w / (w + l) : 0.5; };
  /** Everyone level with, or ahead of, a conference's tenth-best record. */
  const best = (c: number) => { if (!fresh[c]) { const cut = conferences[c].map(t => rate[t]).sort((a, b) => b - a)[Math.min(rules.playIn, conferences[c].length) - 1]; eligible[c] = conferences[c].filter(t => rate[t] >= cut); fresh[c] = 1; } return eligible[c]; };

  /** Splits a level group into ordered groups. One left with several teams needs a drawing, or scores that aren't known. */
  const split = (group: number[], winners: Winners | null, diff: ArrayLike<number> | null, out: number[][]): void => {
    if (group.length === 1) { out.push(group); return; }
    const two = group.length === 2, same = group.every(t => divOf[t] === divOf[group[0]]), c = confOf[group[0]];
    for (let step = 0; step < 7; step++) {
      const what = two ? step : [1, 0, 2, 3, 4, 6, 6][step];
      if (what === 1 && !winners || what === 2 && !same || what === 5 && conferences.length < 2 || what === 6 && !diff) continue;
      if (what === 4 && vague[c] || what === 5 && vague[1 - c]) break; // whose records count isn't settled yet
      let uneven = false;
      for (const t of group) {
        val[t] = what === 0 ? against(t, group) : what === 1 ? winners!()[t] : what === 2 ? against(t, divisions[c].find(d => d.includes(t))!) : what === 3 ? against(t, conferences[c]) : what === 4 ? against(t, best(c)) : what === 5 ? against(t, best(1 - c)) : diff![t];
        if (val[t] !== val[group[0]]) uneven = true;
      }
      if (!uneven) continue;
      if (what === 6 && slack && group.some(a => group.some(b => a !== b && Math.abs(val[a] - val[b]) <= slack))) break;
      const order = [...group].sort((a, b) => val[b] - val[a]), v = order.map(t => val[t]);
      for (let i = 0; i < order.length;) { let j = i; while (j < order.length && v[j] === v[i]) j++; split(order.slice(i, j), winners, diff, out); i = j; }
      return;
    }
    out.push(group);
  };
  const level = (list: number[]) => { const l = [...list].sort((a, b) => rate[b] - rate[a]), out: number[][] = []; for (const t of l) if (out.length && rate[out.at(-1)![0]] === rate[t]) out.at(-1)!.push(t); else out.push([t]); return out; };

  return {
    teams, T, id, conferences, divisions, confOf, rate, split,
    /** Conferences where games left out of `beat` could still change who has a top-ten record. */
    vague,
    /** Call after `beat` or `rate` changes. */
    reset() { fresh.fill(0); },
    /** Who could be each division's winner: one team, or several when it isn't settled. */
    champions: (c: number, diff: ArrayLike<number> | null): number[][] => divisions[c].map(d => { const top = level(d)[0], out: number[][] = []; split(top, null, diff, out); return out[0]; }),
    /** The conference in order, as groups. */
    order(c: number, winners: Winners, diff: ArrayLike<number> | null): number[][] { const out: number[][] = []; for (const g of level(conferences[c])) split(g, winners, diff, out); return out; },
  };
}

/** Places in each conference. With `marginsKnown` false, nothing rests on point difference. */
export function nbaFinish(rules: NbaRules, games: Game[], marginsKnown = games.every(g => !g.outcome || g.playIn || g.homeGoals !== undefined), slack = 0): Map<TeamId, NbaFinish> {
  const recs = nbaRecords(rules, games), T = recs.size, beat = new Uint8Array(T * T), k = tiebreaker(rules, beat, slack);
  for (const g of regular(games)) if (g.outcome) { const h = k.id.get(g.home)!, a = k.id.get(g.away)!; beat[g.outcome === "H" ? h * T + a : a * T + h]++; }
  k.teams.forEach((t, i) => { const r = recs.get(t)!; k.rate[i] = r.gp ? r.w / r.gp : 0.5; });
  const diff = marginsKnown ? k.teams.map(t => recs.get(t)!.gf - recs.get(t)!.ga) : null, out = new Map<TeamId, NbaFinish>();
  k.conferences.forEach((conf, c) => {
    const maybe = k.champions(c, diff), lo = new Map(conf.map(t => [t, 99])), hi = new Map(conf.map(t => [t, 0])), first = new Map<number, number>();
    // An unsettled division title can change who wins a tie, so every possible winner is tried.
    const go = (d: number, winners: Uint8Array): void => {
      if (d < maybe.length) { for (const t of maybe[d]) { const w = winners.slice(); w[t] = 1; go(d + 1, w); } return; }
      let at = 0;
      for (const g of k.order(c, () => winners, diff)) { for (const t of g) { lo.set(t, Math.min(lo.get(t)!, at + 1)); hi.set(t, Math.max(hi.get(t)!, at + g.length)); } [...g].sort((a, b) => a - b).forEach((t, i) => { if (!first.has(t)) first.set(t, at + i + 1); }); at += g.length; }
    };
    go(0, new Uint8Array(T));
    for (const t of conf) out.set(k.teams[t], { place: first.get(t)!, span: [lo.get(t)!, hi.get(t)!], divisionWinner: maybe.some(m => m[0] === t) });
  });
  return out;
}

export interface PlayIn { seven: TeamId | null; eight: TeamId | null; /** Knocked out. */ out: TeamId[]; /** The games still to come whose teams are known, home side first. */ next: [TeamId, TeamId][] }
/** Seventh hosts eighth for the 7 seed; ninth hosts tenth; the first game's loser hosts the second's winner for the 8 seed. */
export function playInState(places: TeamId[], games: Game[]): PlayIn {
  const [seventh, eighth, ninth, tenth] = places, s: PlayIn = { seven: null, eight: null, out: [], next: [] };
  const won = (x: TeamId, y: TeamId): TeamId | null => { const g = games.find(g => g.playIn && g.outcome && (g.home === x && g.away === y || g.home === y && g.away === x)); if (!g) { s.next.push([x, y]); return null; } return g.outcome === "H" ? g.home : g.away; };
  const top = won(seventh, eighth), low = won(ninth, tenth);
  s.seven = top;
  if (low) s.out.push(low === ninth ? tenth : ninth);
  if (top && low) { const host = top === seventh ? eighth : seventh; s.eight = won(host, low); if (s.eight) s.out.push(s.eight === host ? low : host); }
  return s;
}
