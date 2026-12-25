import type { LeagueId } from "../engine/league.ts";
import type { TeamId } from "../engine/types.ts";
import { LOOKS } from "./colors.ts";
import type { OddsFile, SeasonFile, StatusFile, TodayFile } from "../job/files.ts";
export interface Data { league: LeagueId; season: SeasonFile; odds: OddsFile; today: TodayFile; status: StatusFile }
export async function load(league: LeagueId): Promise<Data> {
  const get = async (n: string) => { const r = await fetch(`data/${league}/${n}.json`, { cache: "no-cache" }); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); };
  const now = (await get("current")).season as string;
  const [season, odds, today, status] = await Promise.all(["season", "odds", "today", "status"].map(n => get(`${now}/${n}`)));
  return { league, season, odds, today, status };
}
// Favorites and the last league stay on this device. Storage can be blocked, so every use is guarded.
const recall = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* kept for this visit only */ } };
const KEY = (l: LeagueId) => l === "nhl" ? "playoff-odds:favorites" : `playoff-odds:favorites:${l}`, LAST = "playoff-odds:league";
export function favorites(league: LeagueId, known: TeamId[]): TeamId[] { try { const v = JSON.parse(recall(KEY(league)) ?? "[]"); return Array.isArray(v) ? v.filter(t => known.includes(t)) : []; } catch { return []; } }
export const saveFavorites = (league: LeagueId, f: TeamId[]): void => keep(KEY(league), JSON.stringify(f));
/** The league in the address wins. An address with a team but no league is an NHL link from before MLS was here. */
export function whichLeague(query: string): LeagueId {
  const q = new URLSearchParams(query), l = q.get("league");
  const known = (x: string | null): x is LeagueId => x !== null && Object.hasOwn(LOOKS, x), last = recall(LAST);
  if (known(l)) return l;
  return !q.has("team") && known(last) ? last : "nhl";
}
export const rememberLeague = (l: LeagueId): void => keep(LAST, l);
