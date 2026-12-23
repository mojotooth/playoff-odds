import type { Game, Outcome, Rec, TeamId } from "./types.ts";

export type Mode = "strength" | "coin";
export interface Params {
  /** Added to the home side's log-odds. */
  homeEdge: number;
  /** Log-odds per goal-per-game of rating difference. */
  scale: number;
  /** Games of league-average play mixed into every rating. */
  shrinkGames: number;
  /** Share of games reaching overtime, and share of those reaching a shootout. */
  otRate: number;
  soShare: number;
}

export function chances(mode: Mode, recs: Map<TeamId, Rec>, p: Params): (g: Game) => Record<Outcome, number> {
  const rating = (t: TeamId) => { const r = recs.get(t)!; return (r.gf - r.ga) / (r.gp + p.shrinkGames); };
  const reg = 1 - p.otRate, so = p.otRate * p.soShare, ot = p.otRate - so;
  return g => {
    const h = mode === "coin" ? 0.5 : 1 / (1 + Math.exp(-(p.scale * (rating(g.home) - rating(g.away)) + p.homeEdge))), a = 1 - h;
    return { H: h * reg, HO: h * ot, HS: h * so, A: a * reg, AO: a * ot, AS: a * so };
  };
}
