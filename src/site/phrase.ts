import type { Condition } from "../engine/conditions.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
/** `follow` is the team the sentence is for, and `want` whether it helps or hurts them. */
export function phrase(c: Condition, games: Map<string, Game>, follow?: TeamId, want: "in" | "out" = "in"): string {
  const g = games.get(c.gameId)!, us = city(c.team), them = city(g.home === c.team ? g.away : g.home);
  switch (c.needs) {
    case "point": return `${us} gets at least a point against ${them}`;
    case "regWin": return `${us} beats ${them} in regulation`;
    case "drawn": return `${us} and ${them} draw`;
    case "unbeaten": return c.team === follow || want === "out" ? `${us} wins or draws against ${them}` : `${them} doesn't beat ${us}`;
    default: return `${us} beats ${them}`;
  }
}
