import type { Game, TeamId } from "../engine/types.ts";
import { getJson, pause } from "./http.ts";
import { outcomeOf, type Published } from "./nhlApi.ts";

// ESPN's feed is unofficial and also carries betting lines. Only the fields typed here are ever read.
const SITE = "https://site.api.espn.com/apis";
const CODES: Record<string, TeamId> = { LA: "LAK", NJ: "NJD", SJ: "SJS", TB: "TBL", UTAH: "UTA", WAS: "WSH", MON: "MTL" };
const code = (a: string): TeamId => CODES[a] ?? a;
interface Raw { events: { id: string; date: string; season: { type: number }; status: { type: { name: string; completed: boolean; detail: string } }; competitions: { competitors: { homeAway: string; score?: string; team: { abbreviation: string } }[] }[] }[] }
interface RawTable { children?: RawTable[]; standings?: { entries: { team: { abbreviation: string }; stats: { name: string; value: number }[] }[] } }

const eastern = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export const easternDate = (iso: string | number): string => eastern.format(new Date(iso));
const DETAIL = { Final: "REG", "Final/OT": "OT", "Final/SO": "SO" } as const;

export function parseEspnDay(json: unknown, teams: Set<TeamId>): Game[] {
  return (json as Raw).events.flatMap((e): Game[] => {
    if (e.season.type !== 2) return [];
    const side = (s: string) => e.competitions[0].competitors.find(c => c.homeAway === s)!, h = side("home"), a = side("away");
    const game: Game = { id: e.id, date: easternDate(e.date), home: code(h.team.abbreviation), away: code(a.team.abbreviation) };
    if (!teams.has(game.home) || !teams.has(game.away)) return []; // all-star style events
    const { name, completed, detail } = e.status.type;
    if (/POSTPONED|CANCELED|SUSPENDED/.test(name)) return [{ ...game, tbd: true }];
    if (!completed) return [game];
    const how = DETAIL[detail as keyof typeof DETAIL], hg = Number(h.score), ag = Number(a.score);
    if (!how || !(hg !== ag)) throw new Error(`ESPN game ${e.id} (${game.away} at ${game.home}, ${game.date}) is final but reads "${detail}" ${ag}-${hg}`);
    return [{ ...game, outcome: outcomeOf(hg, ag, how), homeGoals: hg, awayGoals: ag }];
  });
}

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

/** Reads one day at a time. Finished days in `known` are reused, except the last few in case of corrections. */
export async function fetchEspnSeason(from: string, to: string, known: Game[], today: string, teams: Set<TeamId>): Promise<Game[]> {
  const settled = new Set(known.map(g => g.date)), recent = addDays(today, -4), soon = addDays(today, 14);
  for (const g of known) if (g.tbd || !g.outcome && g.date < today) settled.delete(g.date);
  const found = new Map<string, Game>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (known.length && (d < recent || d > soon) && (settled.has(d) || !known.some(g => g.date === d))) {
      for (const g of known) if (g.date === d && !g.tbd) found.set(`k${g.id}`, g);
      continue;
    }
    for (const g of parseEspnDay(await getJson(`${SITE}/site/v2/sports/hockey/nhl/scoreboard?dates=${d.replaceAll("-", "")}`), teams)) found.set(g.id, g);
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
