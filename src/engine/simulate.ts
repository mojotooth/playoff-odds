import { records } from "./record.ts";
import { rng } from "./rng.ts";
import { allTeams, countedMeetings, type NhlRules, type Spot } from "./rules/nhl.ts";
import { ratings, type Mode, type Params } from "./strength.ts";
import { OUTCOMES, type Game, type TeamId } from "./types.ts";

export interface Swing { gameId: string; root: TeamId; ifWin: number; ifLose: number }
export interface SimResult {
  playoffs: Map<TeamId, number>;
  spots: Map<TeamId, Record<Spot, number>>;
  bestRecord: Map<TeamId, number>;
  byPoints: Map<TeamId, Map<number, { n: number; in: number }>>;
  /** Games on `swingDate` that move each team. */
  swings: Map<TeamId, Swing[]>;
  /** Each unplayed game: how both sides' odds stand after winning or losing it. */
  own: Map<string, { home: [win: number, lose: number]; away: [win: number, lose: number] }>;
}
export interface SimOptions { rules: NhlRules; games: Game[]; mode: Mode; params: Params; runs: number; seed: number; swingDate?: string }

const SPOTS: Spot[] = ["D1", "D2", "D3", "WC1", "WC2", "OUT"], OUT = 5, MAXP = 256;
const MIN_SWING = 0.005;

/**
 * Plays out the rest of the season many times. The inner loop works on integers;
 * tests hold it to the same answers as rules/nhl.ts. Ties that survive head-to-head
 * use goals scored so far and then a random pick: future margins aren't simulated.
 */
export function simulate({ rules, games, mode, params, runs, seed, swingDate }: SimOptions): SimResult {
  const teams = allTeams(rules), T = teams.length, id = new Map(teams.map((t, i) => [t, i])), rand = rng(seed);
  const recs = records(teams, games), start = teams.map(t => recs.get(t)!);
  const rated = ratings(mode, recs, params), mean = teams.map(t => rated.get(t)!.mean), sd = teams.map(t => rated.get(t)!.sd), strength = new Float64Array(T);
  const edge = mode === "coin" ? 0 : params.homeEdge, regShare = 1 - params.otRate, otShare = 1 - params.otRate * params.soShare;
  const at = new Map(games.map((g, i) => [g, i]));
  const result = Uint8Array.from(games, g => g.outcome ? OUTCOMES.indexOf(g.outcome) : 0);
  const forfeited = Uint8Array.from(games, g => g.lostPoint ? 1 : 0);
  const left = games.filter(g => !g.outcome), L = left.length;
  const home = Uint8Array.from(left, g => id.get(g.home)!), away = Uint8Array.from(left, g => id.get(g.away)!), where = Uint16Array.from(left, g => at.get(g)!);

  // One sortable number per team: points, regulation wins, ROW, wins. Seven bits is enough for up to 127 games.
  const PT = 2 ** 21, RW = 2 ** 14, ROW = 2 ** 7;
  const base = Float64Array.from(start, r => r.pts * PT + r.rw * RW + r.row * ROW + r.w), key = new Float64Array(T);
  const winAdd = [2 * PT + RW + ROW + 1, 2 * PT + ROW + 1, 2 * PT + 1];
  const goals = start.map(r => (r.gf - r.ga) * 10000 + r.gf);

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
    const coin = new Map(tied.map(t => [t, rand()]));
    return tied.sort((a, b) => share.get(b)! - share.get(a)! || goals[b] - goals[a] || coin.get(b)! - coin.get(a)!);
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
  const spotCount = new Uint32Array(T * 6), best = new Uint32Array(T), ptN = new Uint32Array(T * MAXP), ptIn = new Uint32Array(T * MAXP);
  const tonight = left.flatMap((g, i) => g.date === swingDate ? [i] : []), S = tonight.length;
  const homeWins = new Uint32Array(S), inHome = new Uint32Array(S * T), inAway = new Uint32Array(S * T), spot = new Uint8Array(T);

  const ownHW = new Uint32Array(L), hW = new Uint32Array(L), hL = new Uint32Array(L), aW = new Uint32Array(L), aL = new Uint32Array(L);
  const confOf = new Map(Object.values(rules.conferences).flatMap((c, i) => Object.values(c).flat().map(t => [t, i])));

  for (let run = 0; run < runs; run++) {
    key.set(base);
    for (let t = 0; t < T; t++) strength[t] = sd[t] ? mean[t] + sd[t] * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) : mean[t];
    for (let i = 0; i < L; i++) {
      const u = rand(), p = 1 / (1 + Math.exp(strength[away[i]] - strength[home[i]] - edge)), h = u < p, x = h ? u / p : (u - p) / (1 - p);
      const o = (h ? 0 : 3) + (x < regShare ? 0 : x < otShare ? 1 : 2);
      result[where[i]] = o;
      const how = o % 3, w = o < 3 ? home[i] : away[i];
      key[w] += winAdd[how];
      if (how) key[o < 3 ? away[i] : home[i]] += PT;
    }
    for (const divisions of conf) {
      const rest: number[] = [];
      for (const d of divisions) {
        const o = order([...d]);
        for (let i = 0; i < o.length; i++) if (i < rules.divisionSpots) spot[o[i]] = i; else rest.push(o[i]);
      }
      order(rest).forEach((t, i) => { spot[t] = i < rules.wildCards ? 3 + i : OUT; });
    }
    let top = 0;
    for (let t = 0; t < T; t++) {
      const p = Math.floor(key[t] / PT), inn = spot[t] !== OUT ? 1 : 0;
      spotCount[t * 6 + spot[t]]++; ptN[t * MAXP + p]++; ptIn[t * MAXP + p] += inn;
      if (key[t] > key[top]) top = t;
    }
    const level: number[] = [];
    for (let t = 0; t < T; t++) if (key[t] === key[top]) level.push(t);
    best[level.length > 1 ? breakTie(level)[0] : top]++;
    for (let i = 0; i < L; i++) {
      const h = spot[home[i]] !== OUT ? 1 : 0, a = spot[away[i]] !== OUT ? 1 : 0;
      if (result[where[i]] < 3) { ownHW[i]++; hW[i] += h; aL[i] += a; } else { hL[i] += h; aW[i] += a; }
    }
    for (let s = 0; s < S; s++) {
      const h = result[where[tonight[s]]] < 3, into = h ? inHome : inAway;
      if (h) homeWins[s]++;
      for (let t = 0; t < T; t++) if (spot[t] !== OUT) into[s * T + t]++;
    }
  }

  const each = <V>(f: (t: number) => V) => new Map(teams.map((name, t) => [name, f(t)]));
  const odds = each(t => 1 - spotCount[t * 6 + OUT] / runs);
  return {
    playoffs: odds,
    spots: each(t => Object.fromEntries(SPOTS.map((s, i) => [s, spotCount[t * 6 + i] / runs])) as Record<Spot, number>),
    bestRecord: each(t => best[t] / runs),
    byPoints: each(t => { const m = new Map<number, { n: number; in: number }>(); for (let p = 0; p < MAXP; p++) if (ptN[t * MAXP + p]) m.set(p, { n: ptN[t * MAXP + p], in: ptIn[t * MAXP + p] }); return m; }),
    swings: each(t => tonight.flatMap((gi, s): Swing[] => {
      const n = homeWins[s], m = runs - n, g = left[gi];
      if (confOf.get(g.home) !== confOf.get(teams[t]) && confOf.get(g.away) !== confOf.get(teams[t])) return []; // the other conference can't matter
      if (!n || !m) return [];
      const h = inHome[s * T + t] / n, a = inAway[s * T + t] / m, p = odds.get(teams[t])!, gap = Math.abs(h - a);
      if (gap < Math.max(MIN_SWING, 3 * Math.sqrt(p * (1 - p) * (1 / n + 1 / m)))) return [];
      return [{ gameId: g.id, root: h > a ? g.home : g.away, ifWin: Math.max(h, a), ifLose: Math.min(h, a) }];
    }).sort((x, y) => y.ifWin - y.ifLose - x.ifWin + x.ifLose)),
    own: new Map(left.map((g, i) => { const n = Math.max(1, ownHW[i]), m = Math.max(1, runs - ownHW[i]); return [g.id, { home: [hW[i] / n, hL[i] / m], away: [aW[i] / m, aL[i] / n] }]; })),
  };
}
