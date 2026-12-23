import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { TEAMS } from "./colors.ts";
export interface Pick { gameId: string; outcome: "H" | "HO" | "A" | "AO" }
export interface Link { team?: TeamId; mode?: Mode; picks: Pick[]; replaced: string[]; ignored: number }
/** "?team=ANA&picks=WSH-TOR-1_HO.NYR-BOS-2_A" */
export function encodePicks(team: TeamId, picks: Pick[], mode: Mode, season: string): string {
  return `?team=${team}&season=${season}${mode === "coin" ? "&odds=coin" : ""}${picks.length ? `&picks=${picks.map(p => `${p.gameId}_${p.outcome}`).join(".")}` : ""}`;
}
/** Reads a shared link. Games played since then keep their real results; anything unreadable is skipped. */
export function decodePicks(query: string, games: Game[], season: string): Link {
  const q = new URLSearchParams(query), team = q.get("team") ?? "", out: Link = { picks: [], replaced: [], ignored: 0 }, byId = new Map(games.map(g => [g.id, g])), seen = new Set<string>();
  if (Object.hasOwn(TEAMS, team)) out.team = team;
  if (q.get("odds") === "coin") out.mode = "coin";
  const other = q.has("season") && q.get("season") !== season; // game names repeat every year
  for (const x of (q.get("picks") ?? "").split(".").filter(Boolean).slice(0, 1400)) {
    const [gameId, outcome] = x.split("_"), g = byId.get(gameId);
    if (other || !g || !/^[HA]O?$/.test(outcome ?? "") || seen.has(gameId)) { out.ignored++; continue; }
    seen.add(gameId);
    if (g.outcome) out.replaced.push(gameId); else out.picks.push({ gameId, outcome: outcome as Pick["outcome"] });
  }
  return out;
}
