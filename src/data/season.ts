import { records } from "../engine/record.ts";
import type { Game, TeamId } from "../engine/types.ts";
import type { Published } from "./nhlApi.ts";

export type Source = "espn" | "nhl";
export type Check = { ok: true; source: Source; games: Game[]; notes: string[] } | { ok: false; problems: string[] };

/** Same id whichever feed it came from: "WSH-TOR-1" is Washington's first visit to Toronto. */
export function withIds(games: Game[]): Game[] {
  const seen = new Map<string, number>();
  return [...games].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.away + a.home).localeCompare(b.away + b.home)).map(g => {
    const k = `${g.away}-${g.home}`, n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return { ...g, id: `${k}-${n}` };
  });
}

const FIELDS = ["gp", "pts", "w", "l", "otl", "rw", "row", "gf", "ga"] as const;
function differences(games: Game[], published: Published[], teams: TeamId[]): string[] {
  const recs = records(teams, games), out: string[] = [];
  for (const t of teams) {
    const p = published.find(r => r.team === t), r = recs.get(t)!;
    if (!p) { out.push(`${t} is missing from the published standings`); continue; }
    const bad = FIELDS.filter(f => p[f] !== r[f]);
    if (bad.length) out.push(`${t}: ${bad.map(f => `${f} ${r[f]}, published ${p[f]}`).join("; ")}`);
  }
  return out;
}

/** A team exactly one point and one overtime loss short pulled its goalie in overtime. Credit that to its latest overtime loss. */
function takeBackPoints(games: Game[], published: Published[], teams: TeamId[]): Game[] {
  const recs = records(teams, games);
  let out = games;
  for (const p of published) {
    const r = recs.get(p.team);
    if (!r || r.gp !== p.gp || r.w !== p.w || r.pts - p.pts !== 1 || r.otl - p.otl !== 1) continue;
    const g = out.filter(g => !g.lostPoint && (g.outcome === "AO" && g.home === p.team || g.outcome === "HO" && g.away === p.team)).at(-1);
    if (g) out = out.map(x => x === g ? { ...x, lostPoint: true as const } : x);
  }
  return out;
}

export function reconcile(espn: Game[] | null, nhl: Game[] | null, published: Published[], teams: TeamId[]): Check {
  const problems: string[] = [];
  for (const [source, raw] of [["espn", espn], ["nhl", nhl]] as [Source, Game[] | null][]) {
    if (!raw) { problems.push(`${source}: no data`); continue; }
    const games = takeBackPoints(withIds(raw), published, teams);
    const count = new Map(teams.map(t => [t, 0]));
    for (const g of games) for (const t of [g.home, g.away]) count.set(t, count.get(t)! + 1);
    const lengths = [...new Set(count.values())];
    const bad = [...(lengths.length > 1 ? [`uneven schedule: ${[...count].filter(([, n]) => n !== Math.max(...lengths)).map(([t, n]) => `${t} ${n}`).join(", ")} of ${Math.max(...lengths)}`] : []), ...differences(games, published, teams)];
    if (!bad.length) return { ok: true, source, games, notes: problems };
    problems.push(...bad.map(b => `${source}: ${b}`));
  }
  return { ok: false, problems };
}
