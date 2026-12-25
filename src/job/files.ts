import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { Source } from "../data/season.ts";
import type { Status } from "../engine/proof.ts";
import type { Finishes } from "../engine/finishes.ts";
import type { Scenarios } from "../engine/scenarios.ts";
import type { Swing } from "../engine/simulate.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";

export interface SeasonFile { season: string; games: Game[]; deductions?: Record<TeamId, number> }
/** Odds after each day's games. Arrays follow `teams`. `key` marks which results the day was worked out from. */
export interface OddsDay { date: string; key: string; strength: number[]; coin: number[]; status: Status[]; /** The same for reaching at least a play-in. */ playIn?: { strength: number[]; coin: number[]; status: Status[] } }
export interface OddsFile { teams: TeamId[]; days: OddsDay[] }
export interface TeamToday { playoffs: number; /** At least a play-in game. */ playIn?: number; spots: Record<string, number>; best: number; points: [pts: number, runs: number, made: number][]; swings: Swing[]; own: [gameId: string, win: number, lose: number, draw?: number][] }
export interface TodayFile { through: string; next: string | null; modes: Record<Mode, Record<TeamId, TeamToday>>; scenarios: Record<TeamId, Scenarios>; finishes: Record<string, Finishes> }
export interface StatusFile { updatedAt: string; source?: Source; notes?: string[]; problem?: string[] }

export const read = <T>(path: string): T | null => { try { return JSON.parse(readFileSync(path, "utf8")) as T; } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; } };
export function write(dir: string, name: string, data: unknown): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.tmp`, JSON.stringify(data));
  renameSync(`${dir}/${name}.tmp`, `${dir}/${name}`);
}
