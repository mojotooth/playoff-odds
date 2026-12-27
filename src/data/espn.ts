import type { Game, TeamId } from "../engine/types.ts";
import { getJson, pause } from "./http.ts";
import type { TableRow } from "./season.ts";
import { outcomeOf, type Published } from "./nhlApi.ts";

// ESPN's feed is unofficial and also carries betting lines. Only the fields typed here are ever read.
const SITE = "https://site.api.espn.com/apis";
const CODES: Record<string, TeamId> = { LA: "LAK", NJ: "NJD", SJ: "SJS", TB: "TBL", UTAH: "UTA", WAS: "WSH", MON: "MTL" };
const code = (a: string): TeamId => CODES[a] ?? a;
interface Raw { events: { id: string; date: string; season: { type: number; slug?: string }; status: { type: { name: string; completed: boolean; detail: string } }; competitions: { type?: { abbreviation?: string }; notes?: { headline?: string }[]; competitors: { homeAway: string; score?: string; team: { abbreviation: string } }[] }[] }[] }
interface RawTable { children?: RawTable[]; standings?: { entries: { team: { abbreviation: string }; stats: { name: string; value: number }[] }[] } }

const eastern = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const easternDate = (iso: string | number): string => eastern.format(new Date(iso));
/** Which ESPN pages hold a league, and how to read them. */
export type Feed = "hockey/nhl" | "soccer/usa.1" | "basketball/nba";
const NBA_CODES: Record<string, TeamId> = { GS: "GSW", SA: "SAS", NY: "NYK", NO: "NOP", UTAH: "UTA", WSH: "WAS" };
const MLS_SEASONS = ["regular-season", "sprint-season"];
const DETAIL = { Final: "REG", "Final/OT": "OT", "Final/SO": "SO" } as const;

/**
 * Results ESPN labels in a way this can't read, such as a forfeit, by ESPN's game number (the error names it).
 * Give the score the league counted, or "undated" for a game to be replayed.
 */
export const OVERRIDES: Record<string, { home: number; away: number; how?: "REG" | "OT" | "SO" } | "undated"> = {};

export function parseEspnDay(json: unknown, teams: Set<TeamId>, feed: Feed = "hockey/nhl"): Game[] {
  const soccer = feed === "soccer/usa.1", hoops = feed === "basketball/nba", code = (a: string): TeamId => soccer ? a : (hoops ? NBA_CODES : CODES)[a] ?? a;
  return (json as Raw).events.flatMap((e): Game[] => {
    const playIn = hoops && e.season.type === 5;
    if (soccer ? !MLS_SEASONS.includes(e.season.slug ?? "") : e.season.type !== 2 && !playIn) return [];
    // The NBA Cup final is listed with the regular season but doesn't count.
    const { type, notes } = e.competitions[0];
    if (hoops && (type?.abbreviation === "CC" || notes?.some(n => /(cup|tournament) championship/i.test(n.headline ?? "")))) return [];
    const side = (s: string) => e.competitions[0].competitors.find(c => c.homeAway === s)!, h = side("home"), a = side("away");
    const game: Game = { id: e.id, date: easternDate(e.date), home: code(h.team.abbreviation), away: code(a.team.abbreviation), ...(playIn ? { playIn: true as const } : {}) };
    if (!teams.has(game.home) || !teams.has(game.away)) return []; // all-star style events
    const fixed = OVERRIDES[e.id];
    if (fixed) return [fixed === "undated" ? { ...game, tbd: true } : { ...game, outcome: soccer || hoops ? (fixed.home > fixed.away ? "H" : fixed.home < fixed.away ? "A" : "D") : outcomeOf(fixed.home, fixed.away, fixed.how ?? "REG"), homeGoals: fixed.home, awayGoals: fixed.away }];
    const { name, completed, detail } = e.status.type;
    if (/POSTPONED|CANCELED|SUSPENDED|ABANDONED/.test(name)) return [{ ...game, tbd: true }];
    if (!completed) return [game];
    const how = DETAIL[detail as keyof typeof DETAIL], hg = Number(h.score), ag = Number(a.score);
    if (soccer && name === "STATUS_FULL_TIME" && h.score && a.score && Number.isInteger(hg) && Number.isInteger(ag)) return [{ ...game, outcome: hg > ag ? "H" : hg < ag ? "A" : "D", homeGoals: hg, awayGoals: ag }];
    if (hoops && name === "STATUS_FINAL" && h.score && a.score && hg !== ag) return [{ ...game, outcome: hg > ag ? "H" : "A", homeGoals: hg, awayGoals: ag }];
    if (soccer || hoops || !how || !(hg !== ag)) throw new Error(`Add it to OVERRIDES in src/data/espn.ts: ESPN game ${e.id} (${game.away} at ${game.home}, ${game.date}) is final but reads "${detail}" ${ag}-${hg}`);
    return [{ ...game, outcome: outcomeOf(hg, ag, how), homeGoals: hg, awayGoals: ag }];
  });
}

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

/** Reads one day at a time. Finished days in `known` are reused, except the last few in case of corrections. */
export async function fetchEspnSeason(from: string, to: string, known: Game[], today: string, teams: Set<TeamId>, feed: Feed = "hockey/nhl"): Promise<Game[]> {
  const settled = new Set(known.map(g => g.date)), recent = addDays(today, -4), soon = addDays(today, 14);
  for (const g of known) if (g.tbd || !g.outcome && g.date < today) settled.delete(g.date);
  const found = new Map<string, Game>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (known.length && (d < recent || d > soon) && (settled.has(d) || !known.some(g => g.date === d))) {
      for (const g of known) if (g.date === d && !g.tbd) found.set(`k${g.id}`, g);
      continue;
    }
    for (const g of parseEspnDay(await getJson(`${SITE}/site/v2/sports/${feed}/scoreboard?dates=${d.replaceAll("-", "")}`), teams, feed)) found.set(g.id, g);
    await pause(100);
  }
  return [...found.values()];
}

export async function fetchEspnStandings(): Promise<Published[]> {
  const rows: Published[] = [], walk = (t: RawTable): void => {
    t.children?.forEach(walk);
    for (const e of t.standings?.entries ?? []) {
      const v = (n: string) => e.stats.find(s => s.name === n)?.value ?? NaN;
      rows.push({ team: code(e.team.abbreviation), gp: v("gamesPlayed"), pts: v("points"), w: v("wins"), l: v("losses"), otl: v("otLosses"), rw: v("regWins"), row: v("rotWins"), gf: v("pointsFor"), ga: v("pointsAgainst") });
    }
  };
  walk(await getJson(`${SITE}/v2/sports/hockey/nhl/standings`) as RawTable);
  return rows;
}

export async function fetchMlsTable(season: string): Promise<TableRow[]> {
  return readMlsTable(await getJson(`${SITE}/v2/sports/soccer/usa.1/standings?season=${season}`));
}
export function readMlsTable(json: unknown): TableRow[] {
  return ((json as RawTable).children ?? []).flatMap(c => c.standings?.entries ?? []).map(e => {
    const v = (n: string) => e.stats.find(s => s.name === n)?.value ?? NaN;
    return { team: e.team.abbreviation, gp: v("gamesPlayed"), pts: v("points"), w: v("wins"), d: v("ties"), l: v("losses"), gf: v("pointsFor"), ga: v("pointsAgainst"), deducted: v("deductions") || 0 };
  });
}

export interface NbaRow { team: TeamId; w: number; l: number; diff: number }
export async function fetchNbaTable(season: string): Promise<NbaRow[]> {
  return readNbaTable(await getJson(`${SITE}/v2/sports/basketball/nba/standings?season=${Number(season.slice(0, 4)) + 1}&seasontype=2&level=3`));
}
export function readNbaTable(json: unknown): NbaRow[] {
  const rows: NbaRow[] = [], walk = (t: RawTable): void => {
    t.children?.forEach(walk);
    for (const e of t.standings?.entries ?? []) { const v = (n: string) => e.stats.find(s => s.name === n)?.value ?? NaN, a = e.team.abbreviation; rows.push({ team: NBA_CODES[a] ?? a, w: v("wins"), l: v("losses"), diff: v("pointDifferential") }); }
  };
  walk(json as RawTable);
  return rows;
}
