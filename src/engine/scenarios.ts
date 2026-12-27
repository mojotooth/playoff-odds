import { allowed, conditionsFor, HOCKEY, smallest, type Condition, type Need } from "./conditions.ts";
import type { Table } from "./finishes.ts";
import { playoffStatus, supposedStatus, type Status, type Suppose } from "./proof.ts";
import { records } from "./record.ts";
import { allTeams, type NhlRules } from "./rules/nhl.ts";
import type { Game, Outcome, TeamId } from "./types.ts";

export interface Scenarios {
  /** Each entry is enough on its own, whatever happens in every other game. */
  clinch: Condition[][];
  eliminate: Condition[][];
  /** Points that guarantee a place, whatever anyone else does. Null while no total does, and in the first half of the season. */
  magic: number | null;
  /** Proven: nothing that night can clinch a place or end the season. Without it, a set too long to list might. */
  quiet: boolean;
  /** Where some places only reach a play-in: ways to be sure of at least that, and the wins that guarantee it. `clinch` then means a place in the bracket. */
  playIn?: { clinch: Condition[][]; magic: number | null; /** Sure of the play-in and out of reach of anything better, so no night before it matters. */ locked?: true };
}

/** What a night's games could settle for one team. With a `table` of every finish, answers are exact; without, proven but sometimes a day late. */
export function scenarios(rules: NhlRules, games: Game[], date: string, team: TeamId, table?: Table | null): Scenarios {
  return search({
    conference: Object.values(rules.conferences).map(c => Object.values(c).flat()).find(c => c.includes(team))!, points: records(allTeams(rules), games), win: 2, half: 41,
    status: () => playoffStatus(rules, games, team), supposed: (g, s) => supposedStatus(rules, g, team, s),
    needs: HOCKEY, toClinch: ["win", "regWin"], toGoOut: HOCKEY,
  }, games, date, team, table);
}

/** Is there a set of results for the night after which every finish, or all but those resting on goals, agrees? */
function nightCanSettle(table: Table, tonight: Game[], team: TeamId): boolean {
  const base = table.results, places = tonight.map(g => base ** table.games.indexOf(g)), nights = base ** tonight.length, seen = new Uint8Array(nights), made = table.made.get(team)!, missed = table.missed.get(team)!;
  for (let code = 0; code < table.total; code++) { let n = 0; for (const p of places) n = n * base + Math.floor(code / p) % base; const bit = 1 << (code & 31); if (made[code >>> 5] & bit) seen[n] |= 1; if (missed[code >>> 5] & bit) seen[n] |= 2; }
  return seen.some(x => x !== 3);
}

/** What a league brings to the search. */
export interface Sport {
  conference: TeamId[]; points: Map<TeamId, { pts: number }>; /** Points for a win. */ win: number;
  status(): Status; supposed(games: Game[], suppose?: Suppose): Status;
  /** Half a season. A guaranteed total isn't worth looking for before that. */
  half: number;
  /** Every condition worth naming, and those worth naming about rivals. */
  needs: readonly Need[]; toClinch: readonly Need[]; toGoOut: readonly Need[];
}
export function search(sport: Sport, games: Game[], date: string, team: TeamId, table?: Table | null): Scenarios {
  if (sport.status() !== "open") return { clinch: [], eliminate: [], magic: null, quiet: false };
  const conf = sport.conference, inConf = new Set(conf), most = sport.win;
  const left = games.filter(g => !g.outcome && (g.home === team || g.away === team)).length, reach = (m: number) => sport.supposed(games, { bonus: m }) === "clinched";
  let magic: number | null = null;
  if (left && left <= sport.half && reach(most * left)) { let lo = 0, hi = most * left; while (hi - lo > 1) { const m = lo + hi >> 1; if (reach(m)) hi = m; else lo = m; } magic = hi; }

  const tonight = games.filter(g => g.date === date && !g.outcome && !g.tbd && (inConf.has(g.home) || inConf.has(g.away)) && (!table || table.games.includes(g)));
  const mine = tonight.filter(g => g.home === team || g.away === team), others = tonight.filter(g => !mine.includes(g));
  if (table) {
    const all = tonight.flatMap(g => conditionsFor(g, undefined, sport.needs));
    const sets = (bits: Uint32Array) => { const l = smallest(all, s => table.holds(s, bits), 4); return l.some(s => !s.length) ? [] : l; }; // an empty set means it's already settled
    return { clinch: sets(table.made.get(team)!), eliminate: sets(table.missed.get(team)!), magic, quiet: !nightCanSettle(table, tonight, team) };
  }

  const byId = new Map(games.map(g => [g.id, g]));
  // A set works when every mix of results it allows leads to the same proven answer.
  const proves = (want: Status) => (set: Condition[]): boolean => {
    const go = (i: number, state: Game[]): boolean => i === set.length ? sport.supposed(state) === want
      : allowed(set[i], byId.get(set[i].gameId)!).every(outcome => go(i + 1, state.map(g => g.id === set[i].gameId ? { ...g, outcome } : g)));
    return go(0, games);
  };
  // Better than any real night could be. If that settles nothing, no combination can.
  const possible = (want: "clinched" | "eliminated", lean?: "clinched" | "eliminated"): boolean => {
    const result = (g: Game): Outcome => (g.home === team) === (want === "clinched") ? "H" : "A", gone = new Set(others);
    return sport.supposed(games.filter(g => !gone.has(g)).map(g => mine.includes(g) ? { ...g, outcome: result(g) } : g), { voids: others, voidPoints: want === "clinched" ? 0 : most, ...(lean ? { lean } : {}) }) === want;
  };
  const recs = sport.points;
  const togo = (t: TeamId) => most * games.filter(g => !g.outcome && (g.home === t || g.away === t)).length;
  const rivals = new Set(conf.filter(t => t !== team && recs.get(t)!.pts <= recs.get(team)!.pts + togo(team) && recs.get(t)!.pts + togo(t) >= recs.get(team)!.pts));
  // To clinch we need rivals beaten; to go out we need them winning.
  const find = (want: "clinched" | "eliminated") => {
    if (!possible(want)) return [];
    const all = [...mine.flatMap(g => conditionsFor(g, [want === "clinched" ? team : g.home === team ? g.away : g.home], sport.needs)), ...others.flatMap(g => {
      const sides = [g.home, g.away].filter(t => want === "clinched" ? rivals.has(t === g.home ? g.away : g.home) : rivals.has(t));
      return conditionsFor(g, sides, want === "clinched" ? sport.toClinch : sport.toGoOut);
    })];
    return smallest(all, proves(want), all.length > 24 ? 3 : 4);
  };
  return { clinch: find("clinched"), eliminate: find("eliminated"), magic, quiet: !possible("clinched", "clinched") && !possible("eliminated", "eliminated") };
}
