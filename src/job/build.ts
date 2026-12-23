import { enumerate, finishes } from "../engine/finishes.ts";
import { NHL_PARAMS } from "../engine/params.ts";
import { playoffStatus } from "../engine/proof.ts";
import { allTeams, type NhlRules } from "../engine/rules/nhl.ts";
import { scenarios } from "../engine/scenarios.ts";
import { simulate } from "../engine/simulate.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import type { OddsDay, OddsFile, TeamToday, TodayFile } from "./files.ts";

/** Raise this when the model or rules change, so every past day is worked out again. */
const MODEL = 1;
const MODES: Mode[] = ["strength", "coin"];
export interface Runs { today: number; past: number }

export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const asOf = (games: Game[], date: string): Game[] => games.map(g => g.date <= date ? g : { id: g.id, date: g.date, home: g.home, away: g.away, ...(g.tbd ? { tbd: true as const } : {}) });

/** Last day whose games are all over, looking no further than `today`. */
export function lastFullDay(games: Game[], today: string): string {
  const open = games.filter(g => !g.outcome && !g.tbd).map(g => g.date).sort()[0];
  return open && open <= today ? addDays(open, -1) : today;
}

function keyOf(games: Game[], date: string): string {
  let h = MODEL;
  for (const g of games) if (g.date <= date && g.outcome) for (const c of `${g.id}${g.outcome}${g.homeGoals}${g.awayGoals}${g.lostPoint ?? ""}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

export function build(rules: NhlRules, games: Game[], prev: OddsFile | null, today: string, runs: Runs): { odds: OddsFile; today: TodayFile; computed: number } {
  const teams = allTeams(rules), dated = games.filter(g => !g.tbd), start = dated[0].date, end = games.at(-1)!.date;
  const through = [[lastFullDay(games, today), end].sort()[0], addDays(start, -1)].sort()[1], saved = new Map(prev?.days.map(d => [d.date, d]));
  const next = (dated.find(g => g.date > through) ?? games.find(g => !g.outcome))?.date ?? null, days: OddsDay[] = [];
  const run = (state: Game[], mode: Mode, n: number, swingDate?: string) => simulate({ rules, games: state, mode, params: NHL_PARAMS, runs: n, seed: 20261, swingDate });
  const round = (x: number) => Math.round(x * 1e4) / 1e4;
  let computed = 0;
  for (let date = addDays(start, -1); date <= through; date = addDays(date, 1)) {
    const key = keyOf(games, date), old = saved.get(date), before = days.at(-1);
    if (old?.key === key) { days.push(old); continue; }
    if (before?.key === key) { days.push({ ...before, date }); continue; } // no games that day
    const state = asOf(games, date), odds = (m: Mode) => { const p = run(state, m, runs.past).playoffs; return teams.map(t => round(p.get(t)!)); };
    days.push({ date, key, strength: odds("strength"), coin: odds("coin"), status: teams.map(t => playoffStatus(rules, state, t)) });
    computed++;
  }
  const state = asOf(games, through), modes = {} as TodayFile["modes"], last = { ...days.at(-1)! };
  for (const m of MODES) {
    const r = run(state, m, runs.today, next ?? undefined);
    modes[m] = Object.fromEntries(teams.map((t): [TeamId, TeamToday] => [t, {
      playoffs: round(r.playoffs.get(t)!), spots: Object.fromEntries(Object.entries(r.spots.get(t)!).map(([k, v]) => [k, round(v)])) as TeamToday["spots"], best: round(r.bestRecord.get(t)!),
      points: [...r.byPoints.get(t)!].map(([p, x]) => [p, x.n, x.in]), swings: r.swings.get(t)!.map(s => ({ ...s, ifWin: round(s.ifWin), ifLose: round(s.ifLose) })),
      own: state.filter(g => !g.outcome && (g.home === t || g.away === t)).map(g => [g.id, ...(r.own.get(g.id)![g.home === t ? "home" : "away"].map(round) as [number, number])]),
    }]));
    last[m] = teams.map(t => modes[m][t].playoffs); // the graph's last point is the same number shown on the page
  }
  days[days.length - 1] = last;
  const night: TodayFile["scenarios"] = {}, ends: TodayFile["finishes"] = {};
  if (next) for (const [name, divisions] of Object.entries(rules.conferences)) {
    const table = enumerate(rules, state, name);
    ends[name] = finishes(rules, state, name, table);
    // Listing every finish can settle a team before the general proof does.
    for (const [t, f] of Object.entries(ends[name].teams ?? {})) if (f.in === ends[name].total || f.out === ends[name].total) { last.status = [...last.status]; last.status[teams.indexOf(t)] = f.in ? "clinched" : "eliminated"; }
    for (const t of Object.values(divisions).flat()) night[t] = scenarios(rules, state, next, t, table);
  }
  return { odds: { teams, days }, today: { through, next, modes, scenarios: night, finishes: ends }, computed };
}
