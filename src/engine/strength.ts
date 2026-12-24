import type { Game, Outcome, Rec, TeamId } from "./types.ts";

export type Mode = "strength" | "coin";
export interface Params {
  /** Added to the home side's log-odds. */
  homeEdge: number;
  /** Log-odds per goal-per-game of rating difference. */
  scale: number;
  /** Games of league-average play mixed into every rating. */
  shrinkGames: number;
  /** Spread of one game's goal difference. Sets how unsure each rating is; every simulated season draws its own. */
  gameSpread: number;
  /** Share of games reaching overtime, and share of those reaching a shootout. */
  otRate: number;
  soShare: number;
}

/** Log-odds rating per team and how unsure it is. Coin mode treats every team alike, with certainty. */
export function ratings(mode: Mode, recs: Map<TeamId, Rec>, p: Params): Map<TeamId, { mean: number; sd: number }> {
  return new Map([...recs].map(([t, r]) => {
    const n = r.gp + p.shrinkGames;
    return [t, mode === "coin" ? { mean: 0, sd: 0 } : { mean: p.scale * (r.gf - r.ga) / n, sd: p.scale * p.gameSpread / Math.sqrt(n) }];
  }));
}

/** Best single estimate for one game. */
export function chances(mode: Mode, recs: Map<TeamId, Rec>, p: Params): (g: Game) => Record<Exclude<Outcome, "D">, number> {
  const r = ratings(mode, recs, p), reg = 1 - p.otRate, so = p.otRate * p.soShare, ot = p.otRate - so;
  return g => {
    const h = 1 / (1 + Math.exp(-(r.get(g.home)!.mean - r.get(g.away)!.mean + (mode === "coin" ? 0 : p.homeEdge)))), a = 1 - h;
    return { H: h * reg, HO: h * ot, HS: h * so, A: a * reg, AO: a * ot, AS: a * so };
  };
}
