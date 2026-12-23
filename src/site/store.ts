import type { OddsFile, SeasonFile, StatusFile, TodayFile } from "../job/files.ts";
import type { TeamId } from "../engine/types.ts";
export interface Data { season: SeasonFile; odds: OddsFile; today: TodayFile; status: StatusFile }
export async function load(): Promise<Data> {
  const get = async (n: string) => { const r = await fetch(`data/nhl/${n}.json`, { cache: "no-cache" }); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); };
  const now = (await get("current")).season as string;
  const [season, odds, today, status] = await Promise.all(["season", "odds", "today", "status"].map(n => get(`${now}/${n}`)));
  return { season, odds, today, status };
}
// Favorites stay on this device. Storage can be blocked, so every use is guarded.
const KEY = "playoff-odds:favorites";
export function favorites(known: TeamId[]): TeamId[] { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter(t => known.includes(t)) : []; } catch { return []; } }
export function saveFavorites(f: TeamId[]): void { try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* kept for this visit only */ } }
