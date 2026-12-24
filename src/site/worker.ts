import { LEAGUES, type LeagueId } from "../engine/league.ts";
import type { Status } from "../engine/proof.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import type { Pick } from "./picks.ts";
export interface Ask { id: number; league: LeagueId; season: string; deductions?: Record<TeamId, number>; games: Game[]; picks: Pick[]; mode: Mode; teams: TeamId[] }
export interface Answer { id: number; odds: Record<TeamId, number>; status: Record<TeamId, Status> }
onmessage = (e: MessageEvent<Ask>) => {
  const { id, league, season, deductions, picks, mode, teams } = e.data, chosen = new Map(picks.map(p => [p.gameId, p.outcome])), book = LEAGUES[league].open(season, deductions);
  const games = e.data.games.map(g => chosen.has(g.id) ? { ...g, outcome: chosen.get(g.id) } : g), r = book.run(games, mode, 10000, 20261);
  postMessage({ id, odds: Object.fromEntries(teams.map(t => [t, r.playoffs.get(t)!])), status: Object.fromEntries(teams.map(t => [t, book.supposed(games, t)])) } satisfies Answer);
};
