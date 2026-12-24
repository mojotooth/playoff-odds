import type { Game, Outcome, TeamId } from "./types.ts";

/**
 * One thing that has to happen. Hockey: a team wins, wins in regulation, or at least gets a point.
 * Soccer: a team wins (`beats`), the game is drawn, or a team wins or draws (`unbeaten`).
 */
export type Need = "win" | "regWin" | "point" | "beats" | "drawn" | "unbeaten";
export interface Condition { gameId: string; team: TeamId; needs: Need }

export const HOCKEY: readonly Need[] = ["point", "win", "regWin"], SOCCER: readonly Need[] = ["unbeaten", "drawn", "beats"]; // weakest first
/** Results that satisfy a condition. A shootout win counts as an overtime one. */
const HOME: Record<Need, Outcome[]> = { regWin: ["H"], win: ["H", "HO"], point: ["H", "HO", "AO"], beats: ["H"], drawn: ["D"], unbeaten: ["H", "D"] };
const AWAY: Record<Need, Outcome[]> = { regWin: ["A"], win: ["A", "AO"], point: ["A", "AO", "HO"], beats: ["A"], drawn: ["D"], unbeaten: ["A", "D"] };
export const allowed = (c: Condition, g: Game): Outcome[] => (g.home === c.team ? HOME : AWAY)[c.needs];
export const conditionsFor = (g: Game, sides: TeamId[] = [g.home, g.away], needs: readonly Need[] = HOCKEY): Condition[] =>
  needs.flatMap(n => (n === "drawn" ? [g.home] : sides).map(team => ({ gameId: g.id, team, needs: n })));

const ENOUGH_FOR: Record<Need, Need[]> = { regWin: ["regWin", "win", "point"], win: ["win", "point"], point: ["point"], beats: ["beats", "unbeaten"], drawn: ["drawn", "unbeaten"], unbeaten: ["unbeaten"] };
const implies = (a: Condition, b: Condition) => a.gameId === b.gameId && (a.team === b.team || a.needs === "drawn") && ENOUGH_FOR[a.needs].includes(b.needs);
/** Everything `b` asks for is already asked for by `a`. */
export const covers = (a: Condition[], b: Condition[]) => b.every(y => a.some(x => implies(x, y)));

/**
 * Smallest sets of conditions that `works` accepts, at most one per game. A set that only
 * asks for more than another working set is left out. Sets of `most` are tried only when nothing smaller works.
 */
export function smallest(all: Condition[], works: (set: Condition[]) => boolean, most: number): Condition[][] {
  let found: Condition[][] = [];
  const grow = (set: Condition[], from: number, size: number): void => {
    if (set.length === size) { if (!found.some(f => covers(set, f)) && works(set)) found.push(set); return; }
    for (let i = from; i < all.length; i++) if (!set.some(c => c.gameId === all[i].gameId)) grow([...set, all[i]], i + 1, size);
  };
  for (let size = 0; size <= most; size++) { if (size === most && found.length) break; grow([], 0, size); if (found.some(f => !f.length)) return [[]]; }
  found = found.filter((f, i) => !found.some((g, j) => i !== j && covers(f, g) && (!covers(g, f) || j < i)));
  return found.sort((a, b) => a.length - b.length);
}
