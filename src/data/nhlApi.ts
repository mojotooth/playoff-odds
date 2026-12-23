import type { Game, Outcome, TeamId } from "../engine/types.ts";
import { getJson, pause } from "./http.ts";

const API = "https://api-web.nhle.com/v1";
/** One row of a published standings table. */
export interface Published { team: TeamId; gp: number; pts: number; w: number; l: number; otl: number; rw: number; row: number; gf: number; ga: number; confRank?: number; clinch?: string }

interface RawGame { id: number; gameType: number; gameState: string; gameScheduleState: string; homeTeam: { abbrev: string; score?: number }; awayTeam: { abbrev: string; score?: number }; gameOutcome?: { lastPeriodType: string } }
interface RawSchedule { nextStartDate?: string; regularSeasonStartDate: string; regularSeasonEndDate: string; gameWeek: { date: string; games: RawGame[] }[] }

export function outcomeOf(home: number, away: number, how: "REG" | "OT" | "SO"): Outcome {
  return ((home > away ? "H" : "A") + { REG: "", OT: "O", SO: "S" }[how]) as Outcome;
}

export function parseNhlSchedule(json: unknown): Game[] {
  return (json as RawSchedule).gameWeek.flatMap(d => d.games.flatMap((g): Game[] => {
    if (g.gameType !== 2) return [];
    const game: Game = { id: String(g.id), date: d.date, home: g.homeTeam.abbrev, away: g.awayTeam.abbrev };
    if (["PPD", "CNCL", "SUSP"].includes(g.gameScheduleState)) return [{ ...game, tbd: true }];
    if (g.gameState !== "OFF" && g.gameState !== "FINAL") return [game];
    const how = g.gameOutcome?.lastPeriodType, h = g.homeTeam.score, a = g.awayTeam.score;
    if (h === undefined || a === undefined || h === a || (how !== "REG" && how !== "OT" && how !== "SO")) throw new Error(`NHL game ${g.id} is final but has no usable result`);
    return [{ ...game, outcome: outcomeOf(h, a, how), homeGoals: h, awayGoals: a }];
  }));
}

export async function fetchNhlSeason(season: string): Promise<{ games: Game[]; start: string; end: string }> {
  const first = await getJson(`${API}/schedule/${season.slice(0, 4)}-11-15`) as RawSchedule, start = first.regularSeasonStartDate, end = first.regularSeasonEndDate;
  const games = new Map<string, Game>();
  for (let day: string | undefined = start; day && day <= end;) {
    const week = await getJson(`${API}/schedule/${day}`) as RawSchedule;
    for (const g of parseNhlSchedule(week)) games.set(g.id, g);
    day = week.nextStartDate; await pause();
  }
  return { games: [...games.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1), start, end };
}

export async function fetchNhlStandings(date: string): Promise<Published[]> {
  const rows = (await getJson(`${API}/standings/${date}`) as { standings: Record<string, any>[] }).standings;
  if (!rows.length) throw new Error(`NHL standings for ${date} are empty`);
  return rows.map(r => ({ team: r.teamAbbrev.default, gp: r.gamesPlayed, pts: r.points, w: r.wins, l: r.losses, otl: r.otLosses, rw: r.regulationWins, row: r.regulationPlusOtWins, gf: r.goalFor, ga: r.goalAgainst, confRank: r.conferenceSequence, clinch: r.clinchIndicator }));
}
