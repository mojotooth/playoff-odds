import type { Game, Outcome, TeamId } from "./types.ts";

/** One thing that has to happen: a team wins, wins in regulation, or at least gets a point. */
export interface Condition { gameId: string; team: TeamId; needs: "win" | "regWin" | "point" }

const NEEDS = ["point", "win", "regWin"] as const; // weakest first
/** Results that satisfy a condition. A shootout win counts as an overtime one. */
export const allowed = (c: Condition, g: Game): Outcome[] => g.home === c.team
  ? { regWin: ["H"], win: ["H", "HO"], point: ["H", "HO", "AO"] }[c.needs] as Outcome[]
  : { regWin: ["A"], win: ["A", "AO"], point: ["A", "AO", "HO"] }[c.needs] as Outcome[];
export const conditionsFor = (g: Game, sides: TeamId[] = [g.home, g.away], needs: readonly Condition["needs"][] = NEEDS): Condition[] =>
  needs.flatMap(n => sides.map(team => ({ gameId: g.id, team, needs: n })));

const implies = (a: Condition, b: Condition) => a.gameId === b.gameId && a.team === b.team && NEEDS.indexOf(a.needs) >= NEEDS.indexOf(b.needs);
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
