import type { LeagueId } from "../engine/league.ts";
import { mlsTeams, MLS_RULES } from "../engine/mls/rules.ts";
import { nbaTeams, NBA_RULES } from "../engine/nba/rules.ts";
import { allTeams, NHL_RULES } from "../engine/rules/nhl.ts";
import type { Game } from "../engine/types.ts";
import { fetchEspnSeason, fetchEspnStandings, fetchMlsTable, fetchNbaTable } from "./espn.ts";
import { fetchNhlSeason, fetchNhlStandings } from "./nhlApi.ts";
import { reconcile, reconcileMls, reconcileNba, type Check } from "./season.ts";

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

/** Reads a league's scores and checks them. `known` is the last good schedule; `full` ignores it when fetching. */
export async function fetchChecked(league: LeagueId, season: string, known: Game[], today: string, full: boolean): Promise<Check> {
  const trouble: string[] = [], attempt = async <T>(name: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { trouble.push(`${name}: ${(e as Error).message}`); return null; } };
  const reuse = full ? [] : known, more = { today, last: known };
  let check: Check;
  if (league === "nhl") {
    const teams = allTeams(NHL_RULES[season]), nhl = await attempt("NHL schedule", () => fetchNhlSeason(season)), from = nhl?.start ?? known[0]?.date, to = nhl?.end ?? known.at(-1)?.date;
    const espn = from && to ? await attempt("ESPN scores", () => fetchEspnSeason(from, to, reuse, today, new Set(teams))) : null;
    const table = await attempt("NHL standings", async () => { try { return await fetchNhlStandings(today < to! ? today : to!); } catch { return fetchNhlStandings(addDays(today, -1)); } }) ?? await attempt("ESPN standings", fetchEspnStandings) ?? [];
    check = reconcile(espn, nhl?.games ?? null, table, teams, more);
  } else if (league === "nba") {
    // The play-in follows two days after the last regular games.
    const rules = NBA_RULES[season], espn = await attempt("ESPN scores", () => fetchEspnSeason(rules.start, addDays(rules.end, 7), reuse, today, new Set(nbaTeams(rules)), "basketball/nba"));
    check = reconcileNba(rules, espn, await attempt("ESPN standings", () => fetchNbaTable(season)) ?? [], more);
  } else {
    const rules = MLS_RULES[season], espn = await attempt("ESPN scores", () => fetchEspnSeason(rules.start!, addDays(rules.end!, 3), reuse, today, new Set(mlsTeams(rules)), "soccer/usa.1"));
    check = reconcileMls(rules, espn, await attempt("ESPN table", () => fetchMlsTable(season)) ?? [], more);
  }
  return !trouble.length ? check : check.ok ? { ...check, notes: [...trouble, ...check.notes] } : { ok: false, problems: [...trouble, ...check.problems] };
}
