import { assignable, choose, placeable, type Status, type Suppose } from "../proof.ts";
import type { Game, TeamId } from "../types.ts";
import { DRIFT, nbaConference, nbaFinish, nbaRecords, playInState, regular, type NbaRules } from "./rules.ts";

/** Top six (straight in), top ten (at least the play-in), or the bracket itself, play-in included. */
export type NbaGoal = "direct" | "playIn" | "playoffs";

/** Sure answers from wins and settled season series. Any other tie, and any search that runs long, leaves "open". */
function prove(rules: NbaRules, games: Game[], team: TeamId, k: number, { voids = [], voidPoints = 0, bonus = 0, lean }: Suppose = {}): Status {
  const recs = nbaRecords(rules, games), pool = nbaConference(rules, team).filter(t => t !== team), inPool = new Set(pool);
  for (const g of voids) for (const t of [g.home, g.away]) { const r = recs.get(t)!; r.gp++; if (voidPoints) r.w++; }
  const all = regular(games), left = all.filter(g => !g.outcome), togo = new Map<TeamId, number>(), series = new Map<TeamId, [won: number, lost: number, left: number]>(pool.map(t => [t, [0, 0, 0]]));
  for (const g of left) for (const t of [g.home, g.away]) togo.set(t, (togo.get(t) ?? 0) + 1);
  for (const g of all) { const o = g.home === team ? g.away : g.away === team ? g.home : null, x = o && series.get(o); if (x) x[!g.outcome ? 2 : (g.outcome === "H") === (g.home === team) ? 0 : 1]++; }
  const n = (t: TeamId) => togo.get(t) ?? 0, w = (t: TeamId) => recs.get(t)!.w, inner = left.filter(g => inPool.has(g.home) && inPool.has(g.away));
  let steps = 4000;
  const some = <T,>(from: T[], size: number, works: (set: T[]) => boolean): boolean => { for (const set of choose(from, size)) { if (--steps < 0 || works(set)) return true; } return false; };
  // A season series only settles a tie between exactly two teams, so it counts only when nobody else could be level too.
  const alone = (t: TeamId, at: number) => !pool.some(o => o !== t && w(o) <= at && w(o) + n(o) >= at);

  // Clinched: we lose everything left. Can k rivals finish level or ahead together?
  const low = w(team) + bonus;
  const need = new Map(pool.map(t => { const [won, lost, more] = series.get(t)!; return [t, low + (lean === "clinched" || won > lost + more && alone(t, low) ? 1 : 0) - w(t)]; }));
  const there = pool.filter(t => need.get(t)! <= 0), able = pool.filter(t => need.get(t)! > 0 && need.get(t)! <= n(t)).sort((a, b) => need.get(a)! - n(a) - need.get(b)! + n(b));
  const together = (set: TeamId[]): boolean => {
    const at = new Map(set.map((t, i) => [t, i])), want = set.map(t => need.get(t)! - n(t)), shared: [number, number][] = [];
    for (const g of inner) { const i = at.get(g.home), j = at.get(g.away); if (i !== undefined && j !== undefined) { shared.push([i, j]); want[i]++; want[j]++; } }
    return assignable(want.map(x => Math.max(0, x)), shared);
  };
  if (there.length < k && (there.length + able.length < k || !some(able, k - there.length, together))) return "clinched";
  if (lean === "clinched" && steps < 0) return "clinched";

  // Eliminated: we win everything. Can all but k - 1 rivals be held level or below together?
  const top = w(team) + n(team) + bonus;
  const cap = new Map(pool.map(t => { const [won, lost, more] = series.get(t)!; return [t, top - w(t) - (lean === "eliminated" || lost > won + more && !bonus && alone(t, top) ? 1 : 0)]; }));
  const past = pool.filter(t => cap.get(t)! < 0), busy = (t: TeamId) => inner.filter(g => g.home === t || g.away === t).length;
  const tight = pool.filter(t => cap.get(t)! >= 0 && cap.get(t)! < busy(t)).sort((a, b) => cap.get(a)! - cap.get(b)!);
  const held = (free: TeamId[]): boolean => {
    const f = new Set(free), rest = tight.filter(t => !f.has(t)), at = new Map(rest.map((t, i) => [t, i]));
    // Only games between two tight teams force a win on one of them.
    return placeable(rest.map(t => cap.get(t)!), inner.flatMap((g): [number, number][] => { const i = at.get(g.home), j = at.get(g.away); return i !== undefined && j !== undefined ? [[i, j]] : []; }));
  };
  const spare = k - 1 - past.length;
  steps = 4000;
  if (spare < 0 || !some(tight, Math.min(spare, tight.length), held)) return "eliminated";
  if (lean === "eliminated" && steps < 0) return "eliminated";
  return "open";
}

/** Also answers for supposed results whose scores aren't known: those never settle a tie on point difference. */
export function nbaStatus(rules: NbaRules, games: Game[], team: TeamId, goal: NbaGoal = "playoffs", suppose?: Suppose): Status {
  if (goal === "playoffs") {
    const six = nbaStatus(rules, games, team, "direct", suppose);
    if (six === "clinched") return six;
    const ten = nbaStatus(rules, games, team, "playIn", suppose);
    if (ten === "eliminated" || suppose || !regular(games).every(g => g.outcome)) return ten === "eliminated" ? ten : "open";
    // The regular season is over, so the play-in decides.
    const conf = nbaConference(rules, team), f = nbaFinish(rules, games, undefined, DRIFT), order = [...conf].sort((a, b) => f.get(a)!.place - f.get(b)!.place).slice(rules.direct, rules.playIn);
    if (six === "open" || ten === "open" || order.some(t => f.get(t)!.span[0] !== f.get(t)!.span[1])) return "open";
    const s = playInState(order, games);
    return s.seven === team || s.eight === team ? "clinched" : s.out.includes(team) ? "eliminated" : "open";
  }
  const k = goal === "direct" ? rules.direct : rules.playIn;
  if (!suppose && regular(games).every(g => g.outcome)) { const [best, worst] = nbaFinish(rules, games, undefined, DRIFT).get(team)!.span; return worst <= k ? "clinched" : best > k ? "eliminated" : "open"; }
  return prove(rules, games, team, k, suppose);
}
