import { fastLeague, OUT, PT } from "./fast.ts";
import { records } from "./record.ts";
import { rng } from "./rng.ts";
import type { NhlRules, Spot } from "./rules/nhl.ts";
import { ratings, type Mode, type Params } from "./strength.ts";
import type { Game, TeamId } from "./types.ts";

/** `root` is the side to pull for, or "draw". In soccer `three` holds the odds after a home win, a draw and an away win. */
export interface Swing { gameId: string; root: TeamId | "draw"; ifWin: number; ifLose: number; three?: [number, number, number] }
export interface SimResult {
  playoffs: Map<TeamId, number>;
  spots: Map<TeamId, Record<Spot, number>>;
  bestRecord: Map<TeamId, number>;
  byPoints: Map<TeamId, Map<number, { n: number; in: number }>>;
  /** Games on `swingDate` that move each team. */
  swings: Map<TeamId, Swing[]>;
  /** Each unplayed game: how both sides' odds stand after winning or losing it. */
  /** What the run took each team's strength to be. */
  ratings: Map<TeamId, { mean: number; sd: number }>;
  own: Map<string, { home: [win: number, lose: number]; away: [win: number, lose: number] }>;
}
export interface SimOptions { rules: NhlRules; games: Game[]; mode: Mode; params: Params; runs: number; seed: number; swingDate?: string }

const SPOTS: Spot[] = ["D1", "D2", "D3", "WC1", "WC2", "OUT"], MAXP = 256;
const MIN_SWING = 0.005;

/**
 * Plays out the rest of the season many times. The inner loop works on integers;
 * tests hold it to the same answers as rules/nhl.ts. Ties that survive head-to-head
 * use goals scored so far and then a random pick: future margins aren't simulated.
 */
export function simulate({ rules, games, mode, params, runs, seed, swingDate }: SimOptions): SimResult {
  const rand = rng(seed);
  let goals: number[] = [];
  const { teams, T, id, start, at, result, base, key, winAdd, breakTie, place, conferences } = fastLeague(rules, games, tied => {
    const coin = new Map(tied.map(t => [t, rand()]));
    return (a, b) => goals[b] - goals[a] || coin.get(b)! - coin.get(a)!;
  });
  goals = start.map(r => (r.gf - r.ga) * 10000 + r.gf);
  const rated = ratings(mode, records(teams, games.filter(g => g.homeGoals !== undefined || !g.outcome)), params), mean = teams.map(t => rated.get(t)!.mean), sd = teams.map(t => rated.get(t)!.sd), strength = new Float64Array(T);
  const edge = mode === "coin" ? 0 : params.homeEdge, regShare = 1 - params.otRate, otShare = 1 - params.otRate * params.soShare;
  const left = games.filter(g => !g.outcome), L = left.length;
  const home = Uint8Array.from(left, g => id.get(g.home)!), away = Uint8Array.from(left, g => id.get(g.away)!), where = Uint16Array.from(left, g => at.get(g)!);

  const spotCount = new Uint32Array(T * 6), best = new Uint32Array(T), ptN = new Uint32Array(T * MAXP), ptIn = new Uint32Array(T * MAXP);
  const tonight = left.flatMap((g, i) => g.date === swingDate && !g.tbd ? [i] : []), S = tonight.length;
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
    for (let c = 0; c < conferences; c++) place(c, spot);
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
    playoffs: odds, ratings: rated,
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
