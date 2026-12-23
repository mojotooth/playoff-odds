import { readFileSync } from "node:fs";
import type { Published } from "../src/data/nhlApi.ts";
import type { Game } from "../src/engine/types.ts";
export interface Past { season: string; start: string; end: string; games: Game[]; final: Published[]; marks: Record<string, Record<string, string>> }
export const PAST = ["2022-23", "2023-24", "2024-25", "2025-26"];
export function past(season: string): Past {
  const p = JSON.parse(readFileSync(new URL(`./fixtures/past/${season}.json`, import.meta.url), "utf8"));
  return { ...p, games: p.games.map(([id, date, home, away, outcome, homeGoals, awayGoals]: any[]) => ({ id, date, home, away, outcome, homeGoals, awayGoals, ...(id === "2023021166" ? { lostPoint: true } : {}) })) };
}
/** The season as it stood once every game through `date` was over. */
export const asOf = (games: Game[], date: string): Game[] => games.map(g => g.date <= date ? g : { id: g.id, date: g.date, home: g.home, away: g.away });
