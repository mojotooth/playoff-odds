import { round, type Book, type Night } from "../engine/league.ts";
import { asOf } from "../engine/record.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game } from "../engine/types.ts";
import type { OddsDay, OddsFile, TodayFile } from "./files.ts";

/** Raise this when the model or rules change, so every past day is worked out again. */
const MODEL = 1;
const MODES: Mode[] = ["strength", "coin"], SEED = 20261;
export interface Runs { today: number; past: number }

export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

/** Last day whose games are all over, looking no further than `today`. */
export function lastFullDay(games: Game[], today: string): string {
  const open = games.filter(g => !g.outcome && !g.tbd).map(g => g.date).sort()[0];
  return open && open <= today ? addDays(open, -1) : today;
}

function keyOf(games: Game[], date: string, extra: string): string {
  let h = MODEL;
  for (const c of extra) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  for (const g of games) if (g.date <= date && g.outcome) for (const c of `${g.id}${g.outcome}${g.homeGoals}${g.awayGoals}${g.lostPoint ?? ""}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

export function build(book: Book, games: Game[], prev: OddsFile | null, today: string, runs: Runs): { odds: OddsFile; today: TodayFile; computed: number } {
  const teams = book.teams, dated = games.filter(g => !g.tbd), start = dated[0].date, end = games.at(-1)!.date;
  const through = [[lastFullDay(games, today), end].sort()[0], addDays(start, -1)].sort()[1], saved = new Map(prev?.days.map(d => [d.date, d]));
  const next = (dated.find(g => g.date > through) ?? games.find(g => !g.outcome))?.date ?? null, days: OddsDay[] = [];
  let computed = 0;
  for (let date = addDays(start, -1); date <= through; date = addDays(date, 1)) {
    const key = keyOf(games, date, book.extra), old = saved.get(date), before = days.at(-1);
    if (old?.key === key) { days.push(old); continue; }
    if (before?.key === key) { days.push({ ...before, date }); continue; } // no games that day
    const state = asOf(games, date), odds = (m: Mode) => { const r = book.run(state, m, runs.past, SEED), list = (p: Map<string, number>) => teams.map(t => round(p.get(t)!)); return { all: list(r.playoffs), some: r.playIn && list(r.playIn) }; }, strength = odds("strength"), coin = odds("coin");
    days.push({ date, key, strength: strength.all, coin: coin.all, status: teams.map(t => book.status(state, t)), ...(book.atLeast ? { playIn: { strength: strength.some!, coin: coin.some!, status: teams.map(t => book.atLeast!(state, t)) } } : {}) });
    computed++;
  }
  const state = asOf(games, through), modes = {} as TodayFile["modes"], last = { ...days.at(-1)! };
  for (const m of MODES) {
    modes[m] = book.run(state, m, runs.today, SEED, next ?? undefined).teams();
    if (last.playIn) last.playIn = { ...last.playIn, [m]: teams.map(t => modes[m][t].playIn!) };
    last[m] = teams.map(t => modes[m][t].playoffs); // the graph's last point is the same number shown on the page
  }
  days[days.length - 1] = last;
  const night: Night = next ? book.night(state, next) : { scenarios: {}, finishes: {}, settled: {} };
  if (Object.keys(night.settled).length) last.status = last.status.map((x, i) => night.settled[teams[i]] ?? x);
  if (last.playIn && night.atLeast) last.playIn.status = last.playIn.status.map((x, i) => night.atLeast![teams[i]] ?? x);
  return { odds: { teams, days }, today: { through, next, modes, scenarios: night.scenarios, finishes: night.finishes }, computed };
}
