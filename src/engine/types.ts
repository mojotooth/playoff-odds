export type TeamId = string;
/** Who won and how: regulation, overtime (O) or shootout (S). D is a soccer draw. */
export type Outcome = "H" | "HO" | "HS" | "A" | "AO" | "AS" | "D";
/** Hockey results, in the order the fast loops number them. */
export const OUTCOMES: Outcome[] = ["H", "HO", "HS", "A", "AO", "AS"];
export interface Game {
  id: string;
  /** YYYY-MM-DD in the eastern US, as the league lists it. */
  date: string;
  home: TeamId;
  away: TeamId;
  outcome?: Outcome;
  /** The overtime loser had pulled its goalie, so it forfeits the point and takes a plain loss. */
  lostPoint?: true;
  /** Postponed, or stuck without a result: `date` is only the season's last day until a real one is set. */
  tbd?: true;
  /** An NBA play-in game: after the regular season, and not in the standings. */
  playIn?: true;
  homeGoals?: number;
  awayGoals?: number;
}
export interface Rec { gp: number; w: number; l: number; otl: number; pts: number; rw: number; row: number; gf: number; ga: number }
