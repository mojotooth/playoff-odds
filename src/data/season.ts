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

const place = (g: Game) => `${g.away}@${g.home}`;
const unplayed = ({ id, home, away }: Game, date: string): Game => ({ id, date, home, away, tbd: true });

/**
 * Games without a usable date: postponed, stuck for two days without a result, or gone from the feed though the
 * last good schedule had them. Each is kept only if its teams would otherwise be a game short, so an old entry
 * left beside its new date isn't counted twice.
 */
function settleDates(raw: Game[], today: string, last: Game[]): Game[] {
  const stale = new Date(Date.parse(today) - 2 * 864e5).toISOString().slice(0, 10), end = [...raw, ...last].reduce((d, g) => g.date > d ? g.date : d, "");
  const waits = (g: Game) => !g.outcome && (g.tbd || g.date <= stale), dated = raw.filter(g => !waits(g)), waiting = raw.filter(waits);
  const have = new Map<string, number>(), count = new Map<TeamId, number>(), add = (g: Game) => { have.set(place(g), (have.get(place(g)) ?? 0) + 1); for (const t of [g.home, g.away]) count.set(t, (count.get(t) ?? 0) + 1); };
  raw.filter(g => !waits(g)).forEach(add);
  const had = new Map<string, Game[]>();
  for (const g of last) had.set(place(g), [...had.get(place(g)) ?? [], g]);
  const lost = [...had].flatMap(([k, l]) => l.slice((have.get(k) ?? 0) + waiting.filter(g => place(g) === k).length));
  const full = Math.max(0, ...count.values(), ...[...new Set(last.flatMap(g => [g.home, g.away]))].map(t => last.filter(g => g.home === t || g.away === t).length));
  const kept: Game[] = [];
  for (const g of [...waiting, ...lost]) if ((count.get(g.home) ?? 0) < full && (count.get(g.away) ?? 0) < full) { add(g); kept.push(unplayed(g, end)); }
  return [...dated, ...kept];
}

export interface Known { today?: string; last?: Game[] }
export function reconcile(espn: Game[] | null, nhl: Game[] | null, published: Published[], teams: TeamId[], { today = "2000-01-01", last = [] }: Known = {}): Check {
  const forfeits = new Set(last.filter(g => g.lostPoint).map(g => g.date + place(g)));
  const problems: string[] = [];
  for (const [source, raw] of [["espn", espn], ["nhl", nhl]] as [Source, Game[] | null][]) {
    if (!raw) { problems.push(`${source}: no data`); continue; }
    const games = takeBackPoints(withIds(settleDates(raw, today, last)).map(g => forfeits.has(g.date + place(g)) && g.outcome?.[1] === "O" ? { ...g, lostPoint: true as const } : g), published, teams);
    const count = new Map(teams.map(t => [t, 0]));
    for (const g of games) for (const t of [g.home, g.away]) count.set(t, count.get(t)! + 1);
    const lengths = [...new Set(count.values())];
    const bad = [...(lengths.length > 1 ? [`uneven schedule: ${[...count].filter(([, n]) => n !== Math.max(...lengths)).map(([t, n]) => `${t} ${n}`).join(", ")} of ${Math.max(...lengths)}`] : []), ...differences(games, published, teams)];
    if (!bad.length) return { ok: true, source, games, notes: problems };
    problems.push(...bad.map(b => `${source}: ${b}`));
  }
  return { ok: false, problems };
}
