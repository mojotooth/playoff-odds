import { rng } from "../rng.ts";
import { ratings, type Mode, type Params } from "../strength.ts";
import type { Swing } from "../simulate.ts";
import type { Game, TeamId } from "../types.ts";
import { nbaRecords, regular, tiebreaker, type NbaRules } from "./rules.ts";

export interface NbaSimResult {
  /** The real bracket: straight in, or through the play-in. */
  playoffs: Map<TeamId, number>;
  /** A top-ten finish, so at least a play-in game. */
  atLeastPlayIn: Map<TeamId, number>;
  direct: Map<TeamId, number>;
  /** Chance of each place, first to last in the conference. */
  places: Map<TeamId, number[]>;
  best: Map<TeamId, number>;
  byWins: Map<TeamId, Map<number, { n: number; in: number }>>;
  swings: Map<TeamId, Swing[]>;
  own: Map<string, { home: [win: number, lose: number]; away: [win: number, lose: number] }>;
  ratings: Map<TeamId, { mean: number; sd: number }>;
}
export interface NbaSimOptions { rules: NbaRules; games: Game[]; mode: Mode; params: Params; runs: number; seed: number; swingDate?: string }
const MAXW = 128, MIN_SWING = 0.005;

/** Plays out the rest of the season and the play-in many times. Ties are broken by the league's own rules, down to a likely point difference and then a drawing. */
export function simulateNba({ rules, games, mode, params, runs, seed, swingDate }: NbaSimOptions): NbaSimResult {
  const rand = rng(seed), recs = nbaRecords(rules, games), T = recs.size, beat = new Uint8Array(T * T), k = tiebreaker(rules, beat), { teams, id, conferences, confOf, rate } = k, base = new Uint8Array(T * T);
  const counted = regular(games), left = counted.filter(g => !g.outcome), L0 = left.length;
  for (const g of counted) if (g.outcome) { const h = id.get(g.home)!, a = id.get(g.away)!; base[g.outcome === "H" ? h * T + a : a * T + h]++; }
  // Play-in games come after the regular ones, and only happen in the seasons that reach them.
  const extra = games.filter(g => g.playIn), known = new Map(extra.filter(g => g.outcome).map(g => [id.get(g.home)! * T + id.get(g.away)!, g.outcome === "H"]));
  const all = [...left, ...extra.filter(g => !g.outcome)], L = all.length, listed = new Map(all.slice(L0).map((g, i) => [id.get(g.home)! * T + id.get(g.away)!, L0 + i]));
  const rated = ratings(mode, nbaRecords(rules, games.filter(g => g.homeGoals !== undefined || !g.outcome)), params), mean = teams.map(t => rated.get(t)!.mean), sd = teams.map(t => rated.get(t)!.sd), s = new Float64Array(T);
  const edge = mode === "coin" ? 0 : params.homeEdge, wins0 = teams.map(t => recs.get(t)!.w), now = teams.map(t => recs.get(t)!.gf - recs.get(t)!.ga), togo = teams.map(t => left.filter(g => g.home === t || g.away === t).length), gp = teams.map((t, i) => recs.get(t)!.gp + togo[i]);
  const home = Uint8Array.from(all, g => id.get(g.home)!), away = Uint8Array.from(all, g => id.get(g.away)!), res = new Uint8Array(L), wins = new Uint16Array(T), diff = new Float64Array(T), inn = new Uint8Array(T), W = Math.max(...conferences.map(c => c.length));
  const seat = new Uint32Array(T * W), best = new Uint32Array(T), made = new Uint32Array(T), wn = new Uint32Array(T * MAXW), wi = new Uint32Array(T * MAXW);
  const played = new Uint32Array(L), hw = new Uint32Array(L), h1 = new Uint32Array(L), h0 = new Uint32Array(L), a1 = new Uint32Array(L), a0 = new Uint32Array(L);
  const tonight = all.flatMap((g, i) => g.date === swingDate && !g.tbd ? [i] : []), S = tonight.length, inH = new Uint32Array(S * T), inA = new Uint32Array(S * T);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()), homeWins = (h: number, a: number) => rand() * (1 + Math.exp(s[a] - s[h] - edge)) < 1;
  const shuffle = (g: number[]) => { for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; } return g; };
  /** The winner of a play-in game at `h`. */
  const playIn = (h: number, a: number) => { const at = h * T + a, was = known.get(at); if (was !== undefined) return was ? h : a; const w = homeWins(h, a), i = listed.get(at); if (i !== undefined) res[i] = w ? 1 : 2; return w ? h : a; };

  for (let run = 0; run < runs; run++) {
    beat.set(base); wins.set(wins0); res.fill(0); inn.fill(0); k.reset();
    for (let t = 0; t < T; t++) { s[t] = sd[t] ? mean[t] + sd[t] * gauss() : mean[t]; diff[t] = now[t] + (togo[t] ? params.gameSpread * Math.sqrt(togo[t]) * gauss() : 0); }
    for (let i = 0; i < L0; i++) { const h = home[i], a = away[i]; if (homeWins(h, a)) { res[i] = 1; wins[h]++; beat[h * T + a]++; } else { res[i] = 2; wins[a]++; beat[a * T + h]++; } }
    let top = 0, many = 1;
    for (let t = 0; t < T; t++) { rate[t] = wins[t] / gp[t]; if (t && rate[t] > rate[top]) { top = t; many = 1; } else if (t && rate[t] === rate[top] && rand() * ++many < 1) top = t; }
    best[top]++;
    for (let c = 0; c < conferences.length; c++) {
      let titles: Uint8Array | null = null;
      const winners = () => { if (!titles) { titles = new Uint8Array(T); for (const m of k.champions(c, diff)) titles[m.length > 1 ? m[Math.floor(rand() * m.length)] : m[0]] = 1; } return titles; };
      const order = k.order(c, winners, diff).flatMap(g => g.length > 1 ? shuffle([...g]) : g);
      for (let i = 0; i < order.length; i++) { seat[order[i] * W + i]++; if (i < rules.direct) inn[order[i]] = 1; }
      if (rules.playIn === rules.direct + 4) {
        const [x, y, z, q] = order.slice(rules.direct), seven = playIn(x, y), low = playIn(z, q);
        inn[seven] = 1; inn[playIn(seven === x ? y : x, low)] = 1;
      }
    }
    for (let t = 0; t < T; t++) { made[t] += inn[t]; wn[t * MAXW + wins[t]]++; wi[t * MAXW + wins[t]] += inn[t]; }
    for (let i = 0; i < L; i++) if (res[i]) { played[i]++; const h = inn[home[i]], a = inn[away[i]]; if (res[i] === 1) { hw[i]++; h1[i] += h; a0[i] += a; } else { h0[i] += h; a1[i] += a; } }
    for (let j = 0; j < S; j++) { const r = res[tonight[j]]; if (r) { const into = r === 1 ? inH : inA; for (let t = 0; t < T; t++) into[j * T + t] += inn[t]; } }
  }

  const each = <V>(f: (t: number) => V) => new Map(teams.map((n, t) => [n, f(t)])), upto = (t: number, n: number) => { let x = 0; for (let i = 0; i < n; i++) x += seat[t * W + i]; return x / runs; };
  return {
    playoffs: each(t => made[t] / runs), atLeastPlayIn: each(t => upto(t, rules.playIn)), direct: each(t => upto(t, rules.direct)), places: each(t => Array.from({ length: conferences[confOf[t]].length }, (_, i) => seat[t * W + i] / runs)), best: each(t => best[t] / runs), ratings: rated,
    byWins: each(t => { const m = new Map<number, { n: number; in: number }>(); for (let w = 0; w < MAXW; w++) if (wn[t * MAXW + w]) m.set(w, { n: wn[t * MAXW + w], in: wi[t * MAXW + w] }); return m; }),
    swings: each(t => tonight.flatMap((gi, j): Swing[] => {
      const n = hw[gi], m = played[gi] - n, p = made[t] / runs;
      if (!n || !m || confOf[home[gi]] !== confOf[t] && confOf[away[gi]] !== confOf[t]) return [];
      const h = inH[j * T + t] / n, a = inA[j * T + t] / m, gap = Math.abs(h - a);
      return gap < Math.max(MIN_SWING, 3 * Math.sqrt(p * (1 - p) * (1 / n + 1 / m))) ? [] : [{ gameId: all[gi].id, root: h > a ? all[gi].home : all[gi].away, ifWin: Math.max(h, a), ifLose: Math.min(h, a) }];
    }).sort((x, y) => y.ifWin - y.ifLose - x.ifWin + x.ifLose)),
    own: new Map(all.map((g, i) => { const n = Math.max(1, hw[i]), m = Math.max(1, played[i] - hw[i]); return [g.id, { home: [h1[i] / n, h0[i] / m], away: [a1[i] / m, a0[i] / n] }]; })),
  };
}
