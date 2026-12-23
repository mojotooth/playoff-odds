import type { Game, Rec, TeamId } from "../types.ts";

export interface NhlRules {
  season: string;
  /** Automatic places per division, then wild cards per conference. */
  divisionSpots: number;
  wildCards: number;
  /** conference -> division -> teams */
  conferences: Record<string, Record<string, TeamId[]>>;
}
export type Spot = "D1" | "D2" | "D3" | "WC1" | "WC2" | "OUT";
export interface Finish { in: boolean; spot: Spot; confRank: number; undecided: boolean }

const season = (name: string, twelfth: TeamId): NhlRules => ({
  season: name, divisionSpots: 3, wildCards: 2,
  conferences: {
    East: {
      Atlantic: ["BOS", "BUF", "DET", "FLA", "MTL", "OTT", "TBL", "TOR"],
      Metropolitan: ["CAR", "CBJ", "NJD", "NYI", "NYR", "PHI", "PIT", "WSH"],
    },
    West: {
      Central: [twelfth, "CHI", "COL", "DAL", "MIN", "NSH", "STL", "WPG"],
      Pacific: ["ANA", "CGY", "EDM", "LAK", "SEA", "SJS", "VAN", "VGK"],
    },
  },
});
/** Arizona became Utah for 2024-25. */
export const NHL_RULES: Record<string, NhlRules> = Object.fromEntries(
  [["2022-23", "ARI"], ["2023-24", "ARI"], ["2024-25", "UTA"], ["2025-26", "UTA"], ["2026-27", "UTA"]].map(([s, t]) => [s, season(s, t)]));

export const allTeams = (r: NhlRules): TeamId[] => Object.values(r.conferences).flatMap(c => Object.values(c).flat());

/** Games that count for head-to-head: if one city hosted more, its earliest extra games are dropped. */
export function countedMeetings(a: TeamId, b: TeamId, games: Game[]): Game[] {
  const by = (home: TeamId, away: TeamId) => games.filter(g => g.home === home && g.away === away)
    .sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
  const atA = by(a, b), atB = by(b, a), extra = atA.length - atB.length;
  return extra > 0 ? [...atA.slice(extra), ...atB] : [...atA, ...atB.slice(-extra)];
}

/** Two teams: points earned. Three or more: share of available points. */
export function headToHead(tied: TeamId[], games: Game[]): Map<TeamId, number> {
  const pts = new Map(tied.map(t => [t, 0])), n = new Map(tied.map(t => [t, 0]));
  const add = (m: Map<TeamId, number>, t: TeamId, v: number) => m.set(t, m.get(t)! + v);
  for (let i = 0; i < tied.length; i++) for (let j = i + 1; j < tied.length; j++)
    for (const g of countedMeetings(tied[i], tied[j], games)) {
      if (!g.outcome) continue;
      const homeWon = g.outcome[0] === "H";
      add(n, g.home, 1); add(n, g.away, 1);
      add(pts, homeWon ? g.home : g.away, 2);
      if (g.outcome[1]) add(pts, homeWon ? g.away : g.home, 1);
    }
  return tied.length === 2 ? pts : new Map(tied.map(t => [t, n.get(t) ? pts.get(t)! / (2 * n.get(t)!) : 0]));
}

type Step = (tied: TeamId[], recs: Map<TeamId, Rec>, games: Game[]) => Map<TeamId, number>;
const by = (f: (r: Rec) => number): Step => (tied, recs) => new Map(tied.map(t => [t, f(recs.get(t)!)]));
const STEPS: Step[] = [
  by(r => r.pts), by(r => -r.gp), by(r => r.rw), by(r => r.row), by(r => r.w),
  (tied, _r, games) => headToHead(tied, games),
  by(r => r.gf - r.ga), by(r => r.gf),
];

export function rank(teams: TeamId[], recs: Map<TeamId, Rec>, games: Game[]): { order: TeamId[]; undecided: Set<TeamId> } {
  const undecided = new Set<TeamId>();
  const split = (tied: TeamId[], step: number): TeamId[] => {
    if (tied.length < 2) return tied;
    if (step === STEPS.length) { tied.forEach(t => undecided.add(t)); return tied; }
    const v = STEPS[step](tied, recs, games);
    return [...new Set(v.values())].sort((a, b) => b - a).flatMap(x => split(tied.filter(t => v.get(t) === x), step + 1));
  };
  return { order: split([...teams], 0), undecided };
}

export function finish(rules: NhlRules, recs: Map<TeamId, Rec>, games: Game[]): Map<TeamId, Finish> {
  const out = new Map<TeamId, Finish>();
  for (const divisions of Object.values(rules.conferences)) {
    const undecided = new Set<TeamId>();
    const ranked = (t: TeamId[]) => { const r = rank(t, recs, games); r.undecided.forEach(x => undecided.add(x)); return r.order; };
    const spots = new Map<TeamId, Spot>(), rest: TeamId[] = [];
    for (const d of Object.values(divisions)) ranked(d).forEach((t, i) =>
      i < rules.divisionSpots ? spots.set(t, `D${i + 1}` as Spot) : rest.push(t));
    ranked(rest).forEach((t, i) => spots.set(t, i < rules.wildCards ? `WC${i + 1}` as Spot : "OUT"));
    ranked(Object.values(divisions).flat()).forEach((t, i) =>
      out.set(t, { in: spots.get(t) !== "OUT", spot: spots.get(t)!, confRank: i + 1, undecided: undecided.has(t) }));
  }
  return out;
}
