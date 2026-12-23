import type { Condition } from "../engine/conditions.ts";
import type { Game } from "../engine/types.ts";
import { city } from "./colors.ts";
export function phrase(c: Condition, games: Map<string, Game>): string {
  const g = games.get(c.gameId)!, us = city(c.team), them = city(g.home === c.team ? g.away : g.home);
  return c.needs === "point" ? `${us} gets at least a point against ${them}` : `${us} beats ${them}${c.needs === "regWin" ? " in regulation" : ""}`;
}
