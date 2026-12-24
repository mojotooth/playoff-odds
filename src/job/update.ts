import { fetchEspnSeason, fetchEspnStandings, easternDate } from "../data/espn.ts";
import { fetchNhlSeason, fetchNhlStandings, type Published } from "../data/nhlApi.ts";
import { reconcile, type Check } from "../data/season.ts";
import { allTeams, NHL_RULES } from "../engine/rules/nhl.ts";
import type { Game } from "../engine/types.ts";
import { asOf } from "../engine/record.ts";
import { addDays, build, type Runs } from "./build.ts";
import { read, write, type OddsFile, type SeasonFile, type StatusFile } from "./files.ts";

/** Saves everything from one check. When the check failed, only the status file changes. */
export function save(dir: string, season: string, check: Check, today: string, now: string, runs: Runs, rebuild = false): boolean {
  if (!check.ok) {
    write(dir, "status.json", { ...read<StatusFile>(`${dir}/status.json`), problem: check.problems } satisfies Partial<StatusFile>);
    return false;
  }
  const out = build(NHL_RULES[season], check.games, rebuild ? null : read<OddsFile>(`${dir}/odds.json`), today, runs);
  // Results from a night still in progress wait, so every file describes the same moment.
  write(dir, "season.json", { season, games: asOf(check.games, out.today.through) } satisfies SeasonFile);
  write(dir, "odds.json", out.odds);
  write(dir, "today.json", out.today);
  write(dir, "status.json", { updatedAt: now, source: check.source, ...(check.notes.length ? { notes: check.notes } : {}) } satisfies StatusFile);
  console.log(`${season} through ${out.today.through}: ${out.computed} days worked out, source ${check.source}`, check.notes);
  return true;
}

/** Each season runs until mid-September, then hands over, as long as the next one's rules have been added. */
export function currentSeason(today: string): string {
  const y = Number(today.slice(0, 4)) - (today.slice(5) < "09-15" ? 1 : 0), name = (n: number) => `${n}-${String(n + 1).slice(2)}`;
  return NHL_RULES[name(y)] ? name(y) : Object.keys(NHL_RULES).sort().at(-1)!;
}

async function main(): Promise<void> {
  const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? undefined : process.argv[i + 1]; };
  const today = easternDate(Date.now()), season = arg("season") ?? currentSeason(today), rules = NHL_RULES[season], dir = `public/data/nhl/${season}`;
  if (!rules) throw new Error(`No NHL rules for ${season}. Add them to src/engine/rules/nhl.ts`);
  const teams = allTeams(rules), known = read<SeasonFile>(`${dir}/season.json`)?.games ?? [], trouble: string[] = [];
  const attempt = async <T>(name: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { trouble.push(`${name}: ${(e as Error).message}`); return null; } };
  const nhl = await attempt("NHL schedule", () => fetchNhlSeason(season));
  const from = nhl?.start ?? known[0]?.date, to = nhl?.end ?? known.at(-1)?.date;
  const full = process.argv.includes("--refetch");
  const espn: Game[] | null = from && to ? await attempt("ESPN scores", () => fetchEspnSeason(from, to, full ? [] : known, today, new Set(teams))) : null;
  const table: Published[] = await attempt("NHL standings", async () => { try { return await fetchNhlStandings(today < to! ? today : to!); } catch { return fetchNhlStandings(addDays(today, -1)); } }) ?? await attempt("ESPN standings", fetchEspnStandings) ?? [];
  let check = reconcile(espn, nhl?.games ?? null, table, teams, { today, last: known });
  if (trouble.length) check = check.ok ? { ...check, notes: [...trouble, ...check.notes] } : { ok: false, problems: [...trouble, ...check.problems] };
  if (!save(dir, season, check, today, new Date().toISOString(), { today: 50000, past: 10000 }, process.argv.includes("--rebuild"))) {
    console.error("Kept the last good data.\n" + (check as { problems: string[] }).problems.join("\n"));
    process.exitCode = 1;
  } else if (!arg("season")) write("public/data/nhl", "current.json", { season });
}
if (import.meta.filename === process.argv[1]) await main();
