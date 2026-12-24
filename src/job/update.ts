import { easternDate } from "../data/espn.ts";
import { fetchChecked } from "../data/feeds.ts";
import type { Check } from "../data/season.ts";
import { LEAGUES, type League, type LeagueId } from "../engine/league.ts";
import { asOf } from "../engine/record.ts";
import { addDays, build, type Runs } from "./build.ts";
import { read, write, type OddsFile, type SeasonFile, type StatusFile } from "./files.ts";

/** Saves everything from one check. When the check failed, only the status file changes. */
export function save(dir: string, league: League, season: string, check: Check, today: string, now: string, runs: Runs, rebuild = false): boolean {
  if (!check.ok) {
    write(dir, "status.json", { ...read<StatusFile>(`${dir}/status.json`), problem: check.problems } satisfies Partial<StatusFile>);
    return false;
  }
  const { deductions } = check, out = build(league.open(season, deductions), check.games, rebuild ? null : read<OddsFile>(`${dir}/odds.json`), today, runs);
  // Results from a night still in progress wait, so every file describes the same moment.
  write(dir, "season.json", { season, games: asOf(check.games, out.today.through), ...(deductions ? { deductions } : {}) } satisfies SeasonFile);
  write(dir, "odds.json", out.odds);
  write(dir, "today.json", out.today);
  write(dir, "status.json", { updatedAt: now, source: check.source, ...(check.notes.length ? { notes: check.notes } : {}) } satisfies StatusFile);
  console.log(`${league.name} ${season} through ${out.today.through}: ${out.computed} days worked out, source ${check.source}`, check.notes);
  return true;
}

export interface Job { root: string; today: string; now: string; runs: Runs; only?: LeagueId; season?: string; full?: boolean; rebuild?: boolean; fetch?: typeof fetchChecked }
/** Updates each league by itself: trouble in one never stops or changes another. Returns the leagues that failed. */
export async function updateAll({ root, today, now, runs, only, season, full = false, rebuild = false, fetch = fetchChecked }: Job): Promise<LeagueId[]> {
  const failed: LeagueId[] = [];
  for (const league of Object.values(LEAGUES)) {
    if (only && league.id !== only) continue;
    const s = season ?? league.current(today), dir = `${root}/${league.id}/${s}`;
    const kept = read<SeasonFile>(`${dir}/season.json`)?.games ?? [];
    // Two weeks after the last game nothing changes any more, so the finished season stays as it is.
    if (!full && !rebuild && kept.length && kept.every(g => g.outcome && g.date < addDays(today, -14))) { if (!season) write(`${root}/${league.id}`, "current.json", { season: s }); continue; }
    let check: Check;
    try {
      if (!league.seasons.includes(s)) throw new Error(`No ${league.name} rules for ${s}`);
      check = await fetch(league.id, s, kept, today, full);
    } catch (e) { check = { ok: false, problems: [(e as Error).message] }; }
    let ok = false;
    try { ok = save(dir, league, s, check, today, now, runs, rebuild); } catch (e) { check = { ok: false, problems: [`Working out the odds failed: ${(e as Error).message}`] }; save(dir, league, s, check, today, now, runs); }
    if (ok) { if (!season) write(`${root}/${league.id}`, "current.json", { season: s }); } else { failed.push(league.id); console.error(`${league.name}: kept the last good data.\n${(check as { problems: string[] }).problems.join("\n")}`); }
  }
  return failed;
}

if (import.meta.filename === process.argv[1]) {
  const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? undefined : process.argv[i + 1]; }, flag = (n: string) => process.argv.includes(`--${n}`);
  const only = arg("league"), season = arg("season");
  if (only !== undefined && !(only in LEAGUES)) throw new Error(`Unknown league "${only}". Try ${Object.keys(LEAGUES).join(" or ")}.`);
  if (season && !only) throw new Error("Say which league the season is for: --league nhl or --league mls.");
  const failed = await updateAll({ root: "public/data", today: easternDate(Date.now()), now: new Date().toISOString(), runs: { today: 50000, past: 10000 }, only: only as LeagueId | undefined, season, full: flag("refetch"), rebuild: flag("rebuild") });
  if (failed.length) process.exitCode = 1;
}
