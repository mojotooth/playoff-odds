import { NHL_PARAMS } from "../engine/params.ts";
import { supposedStatus, type Status } from "../engine/proof.ts";
import { NHL_RULES } from "../engine/rules/nhl.ts";
import { simulate } from "../engine/simulate.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import type { Pick } from "./picks.ts";
export interface Ask { id: number; season: string; games: Game[]; picks: Pick[]; mode: Mode; teams: TeamId[] }
export interface Answer { id: number; odds: Record<TeamId, number>; status: Record<TeamId, Status> }
onmessage = (e: MessageEvent<Ask>) => {
  const { id, season, picks, mode, teams } = e.data, chosen = new Map(picks.map(p => [p.gameId, p.outcome])), rules = NHL_RULES[season];
  const games = e.data.games.map(g => chosen.has(g.id) ? { ...g, outcome: chosen.get(g.id) } : g), r = simulate({ rules, games, mode, params: NHL_PARAMS, runs: 10000, seed: 20261 });
  postMessage({ id, odds: Object.fromEntries(teams.map(t => [t, r.playoffs.get(t)!])), status: Object.fromEntries(teams.map(t => [t, supposedStatus(rules, games, t)])) } satisfies Answer);
};
