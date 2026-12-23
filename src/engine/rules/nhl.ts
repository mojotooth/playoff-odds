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
export interface Finish {
  in: boolean; spot: Spot; confRank: number;
  /** The tiebreakers ran out, and it matters: getting in, or the exact spot, isn't settled. */
  undecided: boolean; spotUndecided: boolean;
}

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
      if (g.outcome[1] && !g.lostPoint) add(pts, homeWon ? g.away : g.home, 1);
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

/** With `margins` off, goals aren't known yet, so ties past head-to-head stay undecided. */
export function rank(teams: TeamId[], recs: Map<TeamId, Rec>, games: Game[], margins = true): { order: TeamId[]; undecided: Set<TeamId> } {
  const undecided = new Set<TeamId>();
  const split = (tied: TeamId[], step: number): TeamId[] => {
    if (tied.length < 2) return tied;
    if (step === (margins ? STEPS.length : STEPS.length - 2)) { tied.forEach(t => undecided.add(t)); return tied; }
    const v = STEPS[step](tied, recs, games);
    return [...new Set(v.values())].sort((a, b) => b - a).flatMap(x => split(tied.filter(t => v.get(t) === x), step + 1));
  };
  return { order: split([...teams], 0), undecided };
}

/** `lean` nudges one unresolved team up or down, to see whether its tie matters. */
function place(rules: NhlRules, divisions: TeamId[][], recs: Map<TeamId, Rec>, games: Game[], margins: boolean, lean?: { team: TeamId; up: boolean }) {
  const unresolved = new Set<TeamId>();
  const ranked = (teams: TeamId[]) => {
    const list = !lean || !teams.includes(lean.team) ? teams : lean.up ? [lean.team, ...teams.filter(t => t !== lean.team)] : [...teams.filter(t => t !== lean.team), lean.team];
    const r = rank(list, recs, games, margins); // keeps the given order for teams it can't separate
    r.undecided.forEach(t => unresolved.add(t));
    return r.order;
  };
  const spots = new Map<TeamId, Spot>(), rest: TeamId[] = [];
  for (const d of divisions) ranked(d).forEach((t, i) => i < rules.divisionSpots ? spots.set(t, `D${i + 1}` as Spot) : rest.push(t));
  ranked(rest).forEach((t, i) => spots.set(t, i < rules.wildCards ? `WC${i + 1}` as Spot : "OUT"));
  return { spots, unresolved, order: ranked(divisions.flat()) };
}

export function finish(rules: NhlRules, recs: Map<TeamId, Rec>, games: Game[], margins = true): Map<TeamId, Finish> {
  const out = new Map<TeamId, Finish>();
  for (const c of Object.values(rules.conferences)) {
    const divisions = Object.values(c), main = place(rules, divisions, recs, games, margins);
    const others = [...main.unresolved].flatMap(team => [true, false].map(up => place(rules, divisions, recs, games, margins, { team, up }).spots));
    main.order.forEach((t, i) => {
      const spot = main.spots.get(t)!, alt = others.map(o => o.get(t)!);
      out.set(t, { in: spot !== "OUT", spot, confRank: i + 1, undecided: alt.some(x => (x === "OUT") !== (spot === "OUT")), spotUndecided: alt.some(x => x !== spot) });
    });
  }
  return out;
}
