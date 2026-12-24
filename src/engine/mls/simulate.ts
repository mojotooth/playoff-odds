import { rng } from "../rng.ts";
import type { Mode } from "../strength.ts";
import type { Game, Rec, TeamId } from "../types.ts";
import { mlsRecords, mlsTeams, type MlsRules } from "./rules.ts";

export interface MlsParams {
  /** Goals an average team scores at home and away. */
  homeGoals: number; awayGoals: number;
  /** Games of average play mixed into each team's attack and defence. */
  attackShrink: number; defenceShrink: number;
  /** Share of one-goal games that finish level instead, to match how often real ones do. */
  drawLift: number;
}
/** A team's odds after a home win, a draw and an away win. */
export type Three = [home: number, draw: number, away: number];
export interface MlsSimResult {
  playoffs: Map<TeamId, number>; host: Map<TeamId, number>; shield: Map<TeamId, number>;
  /** Chance of each seed, first to last in the conference. */
  seeds: Map<TeamId, number[]>;
  byPoints: Map<TeamId, Map<number, { n: number; in: number }>>;
  swings: Map<TeamId, { gameId: string; odds: Three }[]>;
  /** Each unplayed game: both sides' odds after winning, drawing or losing it. */
  own: Map<string, { home: Three; away: Three }>;
  ratings: Map<TeamId, { attack: number; defence: number }>;
}
export interface MlsSimOptions { rules: MlsRules; games: Game[]; mode: Mode; params: MlsParams; runs: number; seed: number; swingDate?: string }

/** Log strength of attack and defence, pulled toward average. Defence is goals let in, so lower is better. */
export function mlsRatings(recs: Map<TeamId, Rec>, p: MlsParams): Map<TeamId, { attack: number; defence: number; attackSd: number; defenceSd: number }> {
  const avg = (p.homeGoals + p.awayGoals) / 2;
  return new Map([...recs].map(([t, r]) => { const a = r.gp + p.attackShrink, d = r.gp + p.defenceShrink; return [t, { attack: Math.log((r.gf / avg + p.attackShrink) / a), defence: Math.log((r.ga / avg + p.defenceShrink) / d), attackSd: 1 / Math.sqrt(avg * a), defenceSd: 1 / Math.sqrt(avg * d) }]; }));
}

const MAXP = 128, MIN_SWING = 0.005;

export function simulateMls({ rules, games, mode, params, runs, seed, swingDate }: MlsSimOptions): MlsSimResult {
  const teams = mlsTeams(rules), T = teams.length, id = new Map(teams.map((t, i) => [t, i])), rand = rng(seed), coin = mode === "coin";
  const start = mlsRecords(rules, games), left = games.filter(g => !g.outcome), L = left.length;
  const rated = mlsRatings(mlsRecords(rules, games.filter(g => g.homeGoals !== undefined || !g.outcome), {}), params), R = teams.map(t => rated.get(t)!);
  const home = Uint8Array.from(left, g => id.get(g.home)!), away = Uint8Array.from(left, g => id.get(g.away)!);
  // Picked results come without a score, so one is drawn to match each time.
  const picked = games.filter(g => g.outcome && g.homeGoals === undefined), PK = picked.length, ph = picked.map(g => id.get(g.home)!), pa = picked.map(g => id.get(g.away)!), pk = picked.map(g => g.outcome === "H" ? 0 : g.outcome === "D" ? 1 : 2);
  const avg = (params.homeGoals + params.awayGoals) / 2, lh = Math.log(coin ? avg : params.homeGoals), la = Math.log(coin ? avg : params.awayGoals);
  // One sortable number: points, wins, goal difference, goals scored, then a random fraction.
  const PT = 2 ** 25, WIN = 2 ** 19, GD = 2 ** 9;
  const base = Float64Array.from(teams, t => { const r = start.get(t)!; return (r.pts + 20) * PT + r.w * WIN + (r.gf - r.ga) * GD + r.gf; }), key = new Float64Array(T);
  const conf = Object.values(rules.conferences).map(c => c.map(t => id.get(t)!)), confOf = new Int8Array(T);
  conf.forEach((c, i) => c.forEach(t => { confOf[t] = i; }));
  const att = new Float64Array(T), def = new Float64Array(T), res = new Uint8Array(L), seat = new Uint8Array(T), W = Math.max(...conf.map(c => c.length));
  const seeds = new Uint32Array(T * W), shield = new Uint32Array(T), ptN = new Uint32Array(T * MAXP), ptIn = new Uint32Array(T * MAXP);
  const tonight = left.flatMap((g, i) => g.date === swingDate && !g.tbd ? [i] : []), S = tonight.length, sn = new Uint32Array(S * 3), si = new Uint32Array(S * 3 * T);
  const on = new Uint32Array(L * 3), oh = new Uint32Array(L * 3), oa = new Uint32Array(L * 3);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const goals = (mean: number) => { let k = 0, p = Math.exp(-mean), s = p; const u = rand(); while (u > s && k < 12) { k++; p *= mean / k; s += p; } return k; };
  let x = 0, y = 0;
  const play = (h: number, a: number) => { x = goals(Math.exp(lh + att[h] + def[a])); y = goals(Math.exp(la + att[a] + def[h])); if (Math.abs(x - y) === 1 && rand() < params.drawLift) { if (x < y) x = y; else y = x; } };
  const add = (h: number, a: number) => { const d = x - y; key[h] += d * GD + x + (d > 0 ? 3 * PT + WIN : d ? 0 : PT); key[a] += -d * GD + y + (d < 0 ? 3 * PT + WIN : d ? 0 : PT); };

  for (let run = 0; run < runs; run++) {
    key.set(base);
    if (!coin) for (let t = 0; t < T; t++) { att[t] = R[t].attack + R[t].attackSd * gauss(); def[t] = R[t].defence + R[t].defenceSd * gauss(); }
    for (let i = 0; i < PK; i++) {
      let tries = 0;
      do play(ph[i], pa[i]); while ((x > y ? 0 : x === y ? 1 : 2) !== pk[i] && ++tries < 40);
      if (tries === 40) { x = pk[i] === 2 ? 0 : 1; y = pk[i] === 0 ? 0 : 1; }
      const d = x - y; key[ph[i]] += d * GD + x; key[pa[i]] += -d * GD + y; // points and wins are already in
    }
    for (let i = 0; i < L; i++) { play(home[i], away[i]); res[i] = x > y ? 0 : x === y ? 1 : 2; add(home[i], away[i]); }
    for (let t = 0; t < T; t++) key[t] += rand();
    let top = 0;
    for (const c of conf) { c.sort((a, b) => key[b] - key[a]); for (let i = 0; i < c.length; i++) { seat[c[i]] = i; seeds[c[i] * W + i]++; } if (key[c[0]] > key[top]) top = c[0]; }
    shield[top]++;
    for (let t = 0; t < T; t++) { const p = Math.max(0, Math.floor((key[t] + 2 ** 17) / PT) - 20), k = t * MAXP + p; ptN[k]++; if (seat[t] < rules.places) ptIn[k]++; }
    for (let i = 0; i < L; i++) { const k = i * 3 + res[i]; on[k]++; if (seat[home[i]] < rules.places) oh[k]++; if (seat[away[i]] < rules.places) oa[k]++; }
    for (let s = 0; s < S; s++) { const k = s * 3 + res[tonight[s]]; sn[k]++; for (let t = 0; t < T; t++) if (seat[t] < rules.places) si[k * T + t]++; }
  }

  const each = <V>(f: (t: number) => V) => new Map(teams.map((n, t) => [n, f(t)])), share = (a: number, b: number) => b ? a / b : 0;
  const upto = (t: number, k: number) => { let s = 0; for (let i = 0; i < k; i++) s += seeds[t * W + i]; return s / runs; };
  return {
    playoffs: each(t => upto(t, rules.places)), host: each(t => upto(t, rules.hosts)), shield: each(t => shield[t] / runs),
    seeds: each(t => Array.from({ length: conf[confOf[t]].length }, (_, i) => seeds[t * W + i] / runs)),
    byPoints: each(t => { const m = new Map<number, { n: number; in: number }>(); for (let p = 0; p < MAXP; p++) if (ptN[t * MAXP + p]) m.set(p, { n: ptN[t * MAXP + p], in: ptIn[t * MAXP + p] }); return m; }),
    swings: each(t => tonight.flatMap((gi, s) => {
      if (confOf[home[gi]] !== confOf[t] && confOf[away[gi]] !== confOf[t]) return [];
      const n = [0, 1, 2].map(k => sn[s * 3 + k]);
      if (n.some(v => !v)) return [];
      const odds = [0, 1, 2].map(k => si[(s * 3 + k) * T + t] / n[k]) as Three, hi = odds.indexOf(Math.max(...odds)), lo = odds.indexOf(Math.min(...odds)), p = upto(t, rules.places);
      return odds[hi] - odds[lo] < Math.max(MIN_SWING, 3 * Math.sqrt(p * (1 - p) * (1 / n[hi] + 1 / n[lo]))) ? [] : [{ gameId: left[gi].id, odds }];
    }).sort((a, b) => Math.max(...b.odds) - Math.min(...b.odds) - Math.max(...a.odds) + Math.min(...a.odds))),
    own: new Map(left.map((g, i) => [g.id, { home: [0, 1, 2].map(k => share(oh[i * 3 + k], on[i * 3 + k])) as Three, away: [2, 1, 0].map(k => share(oa[i * 3 + k], on[i * 3 + k])) as Three }])),
    ratings: rated,
  };
}
