import type { Game, Rec, TeamId } from "../types.ts";

export interface MlsRules { season: string; /** First and last scheduled days. */ start?: string; end?: string; /** Playoff places per conference. */ places: number; /** Seeds that host in round one. */ hosts: number; conferences: Record<string, TeamId[]>; /** Points the league has taken away. */ deductions?: Record<TeamId, number> }
/** Goal difference is a range when some results have no score yet: a win adds at least one, a draw nothing. */
export interface MlsRec extends Rec { d: number; gdLo: number; gdHi: number; goalsKnown: boolean }
export interface MlsFinish { in: boolean; seed: number; shield: number; undecided: boolean; /** Best and worst seed and Shield place the tiebreakers leave possible. */ seeds: [number, number]; shields: [number, number] }

const EAST = ["ATL", "CHI", "CIN", "CLB", "CLT", "DC", "MIA", "MTL", "NE", "NSH", "NYC", "ORL", "PHI", "RBNY", "TOR"];
const WEST = ["ATX", "COL", "DAL", "HOU", "LA", "LAFC", "MIN", "POR", "RSL", "SEA", "SJ", "SKC", "STL", "VAN"];
const season = (name: string, places: number, west: TeamId[]): [string, MlsRules] => [name, { season: name, places, hosts: 4, conferences: { East: EAST, West: west } }];
/** San Diego joined in 2025. Nine qualified through 2026; the 2027 Sprint Season takes eight. */
export const MLS_RULES: Record<string, MlsRules> = Object.fromEntries([season("2023", 9, WEST), season("2024", 9, WEST), season("2025", 9, [...WEST, "SD"]), season("2026", 9, [...WEST, "SD"]), ["2027", { ...season("2027", 8, [...WEST, "SD"])[1], start: "2027-02-19", end: "2027-05-08" }]]);
export const mlsTeams = (r: MlsRules): TeamId[] => Object.values(r.conferences).flat();

export function mlsRecords(rules: MlsRules, games: Game[], deductions: Record<TeamId, number> = rules.deductions ?? {}): Map<TeamId, MlsRec> {
  const out = new Map(mlsTeams(rules).map(t => [t, { gp: 0, w: 0, d: 0, l: 0, otl: 0, pts: -(deductions[t] ?? 0), rw: 0, row: 0, gf: 0, ga: 0, gdLo: 0, gdHi: 0, goalsKnown: true } as MlsRec]));
  for (const g of games) {
    if (!g.outcome) continue;
    for (const [t, won, lost, f, a] of [[g.home, g.outcome === "H", g.outcome === "A", g.homeGoals, g.awayGoals], [g.away, g.outcome === "A", g.outcome === "H", g.awayGoals, g.homeGoals]] as const) {
      const r = out.get(t);
      if (!r) throw new Error(`Unknown team in game ${g.id}: ${t}`);
      r.gp++;
      if (won) { r.w++; r.pts += 3; } else if (lost) r.l++; else { r.d++; r.pts++; }
      if (f !== undefined && a !== undefined) { r.gf += f; r.ga += a; r.gdLo += f - a; r.gdHi += f - a; }
      else { r.goalsKnown = false; if (won) { r.gdLo++; r.gdHi = Infinity; } if (lost) { r.gdHi--; r.gdLo = -Infinity; } }
    }
  }
  return out;
}

/** 1 when `a` is sure to finish above `b`, -1 below, 0 when it isn't settled. Past goals scored, MLS's own pages disagree, so nothing settles it. */
export function versus(a: MlsRec, b: MlsRec): number {
  if (a.pts !== b.pts) return a.pts > b.pts ? 1 : -1;
  if (a.w !== b.w) return a.w > b.w ? 1 : -1;
  if (a.gdLo > b.gdHi) return 1;
  if (a.gdHi < b.gdLo) return -1;
  if (a.goalsKnown && b.goalsKnown && a.gf !== b.gf) return a.gf > b.gf ? 1 : -1;
  return 0;
}

export function mlsFinish(rules: MlsRules, recs: Map<TeamId, MlsRec>): Map<TeamId, MlsFinish> {
  const guess = (r: MlsRec) => r.gf - r.ga;
  const spans = (pool: TeamId[]) => {
    const order = [...pool].sort((x, y) => { const a = recs.get(x)!, b = recs.get(y)!; return b.pts - a.pts || b.w - a.w || guess(b) - guess(a) || b.gf - a.gf || (x < y ? -1 : 1); });
    return new Map(order.map((t, i) => { let above = 0, level = 0; for (const o of pool) if (o !== t) { const v = versus(recs.get(o)!, recs.get(t)!); if (v > 0) above++; else if (!v) level++; } return [t, { place: i + 1, span: [above + 1, above + level + 1] as [number, number] }]; }));
  };
  const shield = spans(mlsTeams(rules)), out = new Map<TeamId, MlsFinish>();
  for (const c of Object.values(rules.conferences)) for (const [t, { place, span }] of spans(c))
    out.set(t, { in: place <= rules.places, seed: place, shield: shield.get(t)!.place, undecided: span[0] <= rules.places && span[1] > rules.places, seeds: span, shields: shield.get(t)!.span });
  return out;
}
