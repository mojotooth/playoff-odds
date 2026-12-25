import { readFileSync } from "node:fs";
import { withIds } from "../src/data/season.ts";
import type { Game, Outcome, TeamId } from "../src/engine/types.ts";
type Row = [string, string, TeamId, TeamId, Outcome, number, number, 1?];
export const NBA_PAST = ["2022-23", "2023-24", "2024-25", "2025-26"];
export function nbaPast(season: string): { games: Game[]; table: { team: TeamId; w: number; l: number; diff: number; seed: number }[] } {
  const f = JSON.parse(readFileSync(`tests/fixtures/past/nba-${season}.json`, "utf8")) as { games: Row[]; table: { team: TeamId; w: number; l: number; diff: number; seed: number }[] };
  return { table: f.table, games: withIds(f.games.map(([id, date, home, away, outcome, homeGoals, awayGoals, p]) => ({ id, date, home, away, outcome, homeGoals, awayGoals, ...(p ? { playIn: true as const } : {}) }))) };
}
