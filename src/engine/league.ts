import type { TeamToday } from "../job/files.ts";
import { enumerate, finishes, type Finishes } from "./finishes.ts";
import { mlsEnumerate, mlsFinishes, mlsScenarios } from "./mls/finishes.ts";
import { MLS_PARAMS } from "./mls/params.ts";
import { mlsStatus } from "./mls/proof.ts";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "./mls/rules.ts";
import { simulateMls } from "./mls/simulate.ts";
import { nbaEnumerate, nbaFinishes, nbaScenarios } from "./nba/finishes.ts";
import { NBA_PARAMS } from "./nba/params.ts";
import { nbaStatus } from "./nba/proof.ts";
import { nbaFinish, nbaRecords, nbaTeams, NBA_RULES } from "./nba/rules.ts";
import { simulateNba } from "./nba/simulate.ts";
import { NHL_PARAMS } from "./params.ts";
import { playoffStatus, supposedStatus, type Status } from "./proof.ts";
import { records } from "./record.ts";
import { allTeams, finish, NHL_RULES } from "./rules/nhl.ts";
import { scenarios, type Scenarios } from "./scenarios.ts";
import { simulate } from "./simulate.ts";
import type { Mode } from "./strength.ts";
import type { Game, Rec, TeamId } from "./types.ts";

export type LeagueId = "nhl" | "mls" | "nba";
export interface Night { scenarios: Record<TeamId, Scenarios>; finishes: Record<string, Finishes>; /** Teams that listing every finish has settled. */ settled: Record<TeamId, Status>; /** The same, for reaching at least a play-in. */ atLeast?: Record<TeamId, Status> }
/** One block of the league's own table. Lines are drawn above the rows in `cuts`. */
export interface TableGroup { name: string; teams: TeamId[]; cuts?: number[] }

/** One league's season: everything the job and the page need, with that league's rules inside. */
export interface Book {
  league: LeagueId; season: string; teams: TeamId[]; conferences: Record<string, TeamId[]>;
  /** Anything besides results that the odds depend on. */
  extra: string;
  run(games: Game[], mode: Mode, runs: number, seed: number, swingDate?: string): { playoffs: Map<TeamId, number>; /** Chance of at least a play-in game, where there is one. */ playIn?: Map<TeamId, number>; teams(): Record<TeamId, TeamToday> };
  status(games: Game[], team: TeamId): Status;
  /** Has the team made sure of at least a play-in game, or lost the chance of one? */
  atLeast?(games: Game[], team: TeamId): Status;
  /** For results someone made up, whose scores aren't known. */
  supposed(games: Game[], team: TeamId): Status;
  night(games: Game[], date: string): Night;
  records(games: Game[]): Map<TeamId, Rec & { d?: number }>;
  /** How many get in per conference. */
  places: number;
  table(games: Game[], conference: string): TableGroup[];
}
export interface League {
  id: LeagueId; name: string; draws: boolean; /** Can an overtime win be picked, because it counts differently? */ overtime: boolean; /** What the standings count. */ unit: "points" | "wins"; seasons: string[];
  /** The season to show on a day: the newest whose turn has come and whose rules are in. */
  current(today: string): string;
  /** Between seasons: the next one, and the day it takes over this page. */
  upcoming(today: string): { season: string; from: string } | null;
  open(season: string, deductions?: Record<TeamId, number>): Book;
}

export const round = (x: number): number => Math.round(x * 1e4) / 1e4;
const settled = (ends: Record<string, Finishes>): Record<TeamId, Status> => Object.fromEntries(Object.values(ends).flatMap(e => Object.entries(e.teams ?? {}).flatMap(([t, f]): [TeamId, Status][] => f.in === e.total ? [[t, "clinched"]] : f.out === e.total ? [[t, "eliminated"]] : [])));
const plays = (g: Game, t: TeamId) => !g.outcome && (g.home === t || g.away === t);

const nhl: League = {
  id: "nhl", name: "NHL", draws: false, overtime: true, unit: "points", seasons: Object.keys(NHL_RULES),
  // Each season runs until mid-September, then hands over.
  current(today) {
    const y = Number(today.slice(0, 4)) - (today.slice(5) < "09-15" ? 1 : 0), name = `${y}-${String(y + 1).slice(2)}`;
    return NHL_RULES[name] ? name : Object.keys(NHL_RULES).sort().at(-1)!;
  },
  upcoming: () => null,
  open(season) {
    const rules = NHL_RULES[season], teams = allTeams(rules), conferences = Object.fromEntries(Object.entries(rules.conferences).map(([c, d]) => [c, Object.values(d).flat()]));
    return {
      league: "nhl", season, teams, conferences, extra: "", places: 2 * rules.divisionSpots + rules.wildCards,
      run(games, mode, runs, seed, swingDate) {
        const r = simulate({ rules, games, mode, params: NHL_PARAMS, runs, seed, swingDate });
        return { playoffs: r.playoffs, teams: () => Object.fromEntries(teams.map((t): [TeamId, TeamToday] => [t, {
          playoffs: round(r.playoffs.get(t)!), spots: Object.fromEntries(Object.entries(r.spots.get(t)!).map(([k, v]) => [k, round(v)])), best: round(r.bestRecord.get(t)!),
          points: [...r.byPoints.get(t)!].map(([p, x]) => [p, x.n, x.in]), swings: r.swings.get(t)!.map(s => ({ ...s, ifWin: round(s.ifWin), ifLose: round(s.ifLose) })),
          own: games.filter(g => plays(g, t)).map(g => [g.id, ...(r.own.get(g.id)![g.home === t ? "home" : "away"].map(round) as [number, number])]),
        }])) };
      },
      status: (games, t) => playoffStatus(rules, games, t), supposed: (games, t) => supposedStatus(rules, games, t),
      night(games, date) {
        const ends: Night["finishes"] = {}, night: Night["scenarios"] = {};
        for (const [c, list] of Object.entries(conferences)) { const table = enumerate(rules, games, c); ends[c] = finishes(rules, games, c, table); for (const t of list) night[t] = scenarios(rules, games, date, t, table); }
        return { scenarios: night, finishes: ends, settled: settled(ends) };
      },
      records: games => records(teams, games),
      table(games, conference) {
        const f = finish(rules, records(teams, games), games), rank = (l: TeamId[]) => l.sort((a, b) => f.get(a)!.confRank - f.get(b)!.confRank), top = (t: TeamId) => f.get(t)!.spot[0] === "D";
        return [...Object.entries(rules.conferences[conference]).map(([name, d]) => ({ name, teams: rank(d.filter(top)) })), { name: "Wild card", teams: rank(conferences[conference].filter(t => !top(t))), cuts: [rules.wildCards] }];
      },
    };
  },
};

const takesOver = (start: string) => new Date(Date.parse(start) - 14 * 864e5).toISOString().slice(0, 10);
const mls: League = {
  id: "mls", name: "MLS", draws: true, overtime: false, unit: "points", seasons: Object.keys(MLS_RULES),
  // A new season takes over two weeks before it starts. Until then the last one stays up.
  current: today => Object.values(MLS_RULES).filter(r => !r.start || takesOver(r.start) <= today).at(-1)!.season,
  upcoming(today) { const r = Object.values(MLS_RULES).find(r => r.start && takesOver(r.start) > today); return r ? { season: r.season, from: takesOver(r.start!) } : null; },
  open(season, deductions = {}) {
    const rules = { ...MLS_RULES[season], deductions }, teams = mlsTeams(rules);
    return {
      league: "mls", season, teams, places: rules.places, conferences: rules.conferences, extra: Object.keys(deductions).length ? JSON.stringify(deductions) : "",
      run(games, mode, runs, seed, swingDate) {
        const r = simulateMls({ rules, games, mode, params: MLS_PARAMS, runs, seed, swingDate }), byId = new Map(games.map(g => [g.id, g]));
        return { playoffs: r.playoffs, teams: () => Object.fromEntries(teams.map((t): [TeamId, TeamToday] => [t, {
          playoffs: round(r.playoffs.get(t)!), best: round(r.shield.get(t)!),
          spots: { HOST: round(r.host.get(t)!), ...Object.fromEntries(r.seeds.get(t)!.slice(0, rules.places).map((v, i) => [`S${i + 1}`, round(v)])), OUT: round(1 - r.playoffs.get(t)!) },
          points: [...r.byPoints.get(t)!].map(([p, x]) => [p, x.n, x.in]),
          swings: r.swings.get(t)!.map(({ gameId, odds }) => { const g = byId.get(gameId)!, hi = Math.max(...odds), own = g.home === t ? 0 : g.away === t ? 2 : -1, k = own >= 0 && odds[own as 0 | 2] > hi - 0.005 ? own : odds.indexOf(hi); return { gameId, root: k === 0 ? g.home : k === 1 ? "draw" : g.away, ifWin: round(hi), ifLose: round(Math.min(...odds)), three: odds.map(round) as [number, number, number] }; }),
          own: games.filter(g => plays(g, t)).map(g => { const [w, d, l] = r.own.get(g.id)![g.home === t ? "home" : "away"].map(round); return [g.id, w, l, d]; }),
        }])) };
      },
      status: (games, t) => mlsStatus(rules, games, t), supposed: (games, t) => mlsStatus(rules, games, t),
      night(games, date) {
        const ends: Night["finishes"] = {}, night: Night["scenarios"] = {};
        for (const [c, list] of Object.entries(rules.conferences)) { const table = mlsEnumerate(rules, games, c); ends[c] = mlsFinishes(rules, games, c, table); for (const t of list) night[t] = mlsScenarios(rules, games, date, t, table); }
        return { scenarios: night, finishes: ends, settled: settled(ends) };
      },
      records: games => mlsRecords(rules, games),
      table(games, conference) { const f = mlsFinish(rules, mlsRecords(rules, games)); return [{ name: "", teams: [...rules.conferences[conference]].sort((a, b) => f.get(a)!.seed - f.get(b)!.seed), cuts: [rules.places] }]; },
    };
  },
};
const nba: League = {
  id: "nba", name: "NBA", draws: false, overtime: false, unit: "wins", seasons: Object.keys(NBA_RULES),
  current: today => Object.values(NBA_RULES).filter(r => takesOver(r.start) <= today).at(-1)!.season,
  upcoming(today) { const r = Object.values(NBA_RULES).find(r => takesOver(r.start) > today); return r ? { season: r.season, from: takesOver(r.start) } : null; },
  open(season) {
    const rules = NBA_RULES[season], teams = nbaTeams(rules), conferences = Object.fromEntries(Object.entries(rules.conferences).map(([c, d]) => [c, Object.values(d).flat()]));
    return {
      league: "nba", season, teams, conferences, extra: "", places: 8,
      run(games, mode, runs, seed, swingDate) {
        const r = simulateNba({ rules, games, mode, params: NBA_PARAMS, runs, seed, swingDate });
        return { playoffs: r.playoffs, playIn: r.atLeastPlayIn, teams: () => Object.fromEntries(teams.map((t): [TeamId, TeamToday] => { const least = r.atLeastPlayIn.get(t)!, six = r.direct.get(t)!, inn = r.playoffs.get(t)!; return [t, {
          playoffs: round(inn), playIn: round(least), best: round(r.best.get(t)!),
          spots: { DIRECT: round(six), ...Object.fromEntries(r.places.get(t)!.slice(0, rules.direct).map((v, i) => [`P${i + 1}`, round(v)])), PI: round(least - six), VIA: round(inn - six), OUT: round(1 - inn) },
          points: [...r.byWins.get(t)!].map(([w, x]) => [w, x.n, x.in]), swings: r.swings.get(t)!.map(s => ({ ...s, ifWin: round(s.ifWin), ifLose: round(s.ifLose) })),
          own: games.filter(g => plays(g, t)).map(g => [g.id, ...(r.own.get(g.id)![g.home === t ? "home" : "away"].map(round) as [number, number])]),
        }]; })) };
      },
      status: (games, t) => nbaStatus(rules, games, t), supposed: (games, t) => nbaStatus(rules, games, t), atLeast: (games, t) => nbaStatus(rules, games, t, "playIn"),
      night(games, date) {
        const ends: Night["finishes"] = {}, night: Night["scenarios"] = {}, atLeast: Record<TeamId, Status> = {};
        for (const [c, list] of Object.entries(conferences)) {
          const table = nbaEnumerate(rules, games, c); ends[c] = nbaFinishes(rules, games, c, table);
          for (const t of list) night[t] = nbaScenarios(rules, games, date, t, table);
          for (const [t, f] of Object.entries(ends[c].teams ?? {})) if (f.out === ends[c].total) atLeast[t] = "eliminated"; else if (f.in + f.playIn!.count === ends[c].total) atLeast[t] = "clinched";
        }
        return { scenarios: night, finishes: ends, settled: settled(ends), atLeast };
      },
      records: games => nbaRecords(rules, games),
      table(games, conference) { const f = nbaFinish(rules, games); return [{ name: "", teams: [...conferences[conference]].sort((a, b) => f.get(a)!.place - f.get(b)!.place), cuts: [rules.direct, rules.playIn] }]; },
    };
  },
};
export const LEAGUES: Record<LeagueId, League> = { nhl, mls, nba };
