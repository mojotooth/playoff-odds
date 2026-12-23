import { allowed, conditionsFor, smallest, type Condition } from "./conditions.ts";
import type { Table } from "./finishes.ts";
import { playoffStatus, supposedStatus, type Status } from "./proof.ts";
import { records } from "./record.ts";
import { allTeams, type NhlRules } from "./rules/nhl.ts";
import type { Game, TeamId } from "./types.ts";

export interface Scenarios {
  /** Each entry is enough on its own, whatever happens in every other game. */
  clinch: Condition[][];
  eliminate: Condition[][];
  /** Points that guarantee a place, whatever anyone else does. Null while no total does, and in the first half of the season. */
  magic: number | null;
}

/** What a night's games could settle for one team. With a `table` of every finish, answers are exact; without, proven but sometimes a day late. */
export function scenarios(rules: NhlRules, games: Game[], date: string, team: TeamId, table?: Table | null): Scenarios {
  if (playoffStatus(rules, games, team) !== "open") return { clinch: [], eliminate: [], magic: null };
  const conf = Object.values(rules.conferences).map(c => Object.values(c).flat()).find(c => c.includes(team))!, inConf = new Set(conf);
  const left = games.filter(g => !g.outcome && (g.home === team || g.away === team)).length, reach = (m: number) => supposedStatus(rules, games, team, { bonus: m }) === "clinched";
  let magic: number | null = null;
  if (left && left <= 41 && reach(2 * left)) { let lo = 0, hi = 2 * left; while (hi - lo > 1) { const m = lo + hi >> 1; if (reach(m)) hi = m; else lo = m; } magic = hi; }

  const tonight = games.filter(g => g.date === date && !g.outcome && !g.tbd && (inConf.has(g.home) || inConf.has(g.away)) && (!table || table.games.includes(g)));
  const mine = tonight.find(g => g.home === team || g.away === team), others = tonight.filter(g => g !== mine);
  if (table) {
    const all = tonight.flatMap(g => conditionsFor(g));
    const sets = (bits: Uint32Array) => { const l = smallest(all, s => table.holds(s, bits), 4); return l.some(s => !s.length) ? [] : l; }; // an empty set means it's already settled
    return { clinch: sets(table.made.get(team)!), eliminate: sets(table.missed.get(team)!), magic };
  }

  const byId = new Map(games.map(g => [g.id, g]));
  // A set works when every mix of results it allows leads to the same proven answer.
  const proves = (want: Status) => (set: Condition[]): boolean => {
    const go = (i: number, state: Game[]): boolean => i === set.length ? supposedStatus(rules, state, team) === want
      : allowed(set[i], byId.get(set[i].gameId)!).every(outcome => go(i + 1, state.map(g => g.id === set[i].gameId ? { ...g, outcome } : g)));
    return go(0, games);
  };
  // Better than any real night could be. If that settles nothing, no combination can.
  const possible = (want: "clinched" | "eliminated"): boolean => {
    const win = mine && (mine.home === team) === (want === "clinched") ? "H" as const : "A" as const, gone = new Set(others);
    return supposedStatus(rules, games.filter(g => !gone.has(g)).map(g => g === mine ? { ...g, outcome: win } : g), team, { voids: others, voidPoints: want === "clinched" ? 0 : 2 }) === want;
  };
  const recs = records(allTeams(rules), games), foe = mine && (mine.home === team ? mine.away : mine.home);
  const togo = (t: TeamId) => 2 * games.filter(g => !g.outcome && (g.home === t || g.away === t)).length;
  const rivals = new Set(conf.filter(t => t !== team && recs.get(t)!.pts <= recs.get(team)!.pts + togo(team) && recs.get(t)!.pts + togo(t) >= recs.get(team)!.pts));
  // To clinch we need rivals beaten; to go out we need them winning.
  const search = (want: "clinched" | "eliminated") => {
    if (!possible(want)) return [];
    const all = [...(mine ? conditionsFor(mine, [want === "clinched" ? team : foe!]) : []), ...others.flatMap(g => {
      const sides = [g.home, g.away].filter(t => want === "clinched" ? rivals.has(t === g.home ? g.away : g.home) : rivals.has(t));
      return conditionsFor(g, sides, want === "clinched" ? ["win", "regWin"] : ["point", "win", "regWin"]);
    })];
    return smallest(all, proves(want), all.length > 24 ? 3 : 4);
  };
  return { clinch: search("clinched"), eliminate: search("eliminated"), magic };
}
