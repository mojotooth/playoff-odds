import { readFileSync } from "node:fs";
import type { Game } from "../src/engine/types.ts";
export interface MlsPast { season: string; games: Game[]; final: Record<string, { team: string; points: number; wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number; rank: number; gamesPlayed: number; note?: string }[]> }
export const MLS_PAST = ["2023", "2024", "2025", "2026"];
export function mlsPast(season: string): MlsPast {
  const p = JSON.parse(readFileSync(new URL(`./fixtures/past/mls-${season}.json`, import.meta.url), "utf8"));
  return { ...p, games: p.games.map(([id, date, home, away, outcome, homeGoals, awayGoals]: any[]) => ({ id, date, home, away, outcome, homeGoals, awayGoals })) };
}
