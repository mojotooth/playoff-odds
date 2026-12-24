import type { Status, Suppose } from "../proof.ts";
import type { Game, TeamId } from "../types.ts";
import { mlsFinish, mlsRecords, mlsTeams, type MlsFinish, type MlsRules } from "./rules.ts";

export type Goal = "playoffs" | "host" | "first" | "shield";
const target = (rules: MlsRules, goal: Goal) => goal === "playoffs" ? rules.places : goal === "host" ? rules.hosts : 1;
export function mlsFinishStatus(rules: MlsRules, f: MlsFinish, goal: Goal): Status {
  const [best, worst] = goal === "shield" ? f.shields : f.seeds, k = target(rules, goal);
  return worst <= k ? "clinched" : best > k ? "eliminated" : "open";
}

/** Steps the exact search may take for one question. Past that, the answer is "open". */
const STEPS = 200_000;

/**
 * Is there a set of results that gives each team at least `need`, or at most `cap`, points from the games between them?
 * First a loose test that splits each game's points any way at all: if even that fails, no real results work.
 * Then a real search over home, draw and away.
 */
function possible(bound: number[], matches: [number, number][], kind: "need" | "cap", budget: { left: number }): boolean {
  const n = bound.length, deg = new Int32Array(n);
  for (const [a, b] of matches) { deg[a]++; deg[b]++; }
  if (kind === "need" ? bound.some((b, i) => b > 3 * deg[i]) : bound.some(b => b < 0)) return false;
  // Loose: 3 points to share per game when teams need them, at least 2 to place when they are capped.
  const tokens = matches.flatMap(m => kind === "need" ? [m, m, m] : [m, m]), owner = new Int16Array(tokens.length).fill(-1), has = new Int32Array(n), of = bound.map((_, i) => tokens.flatMap((m, k) => m[0] === i || m[1] === i ? [k] : []));
  let seen = new Uint8Array(n);
  if (kind === "need") {
    if (bound.reduce((s, b) => s + Math.max(0, b), 0) > tokens.length) return false;
    const grab = (i: number): boolean => {
      for (const k of of[i]) if (owner[k] < 0) { owner[k] = i; return true; }
      for (const k of of[i]) { const o = owner[k]; if (o !== i && !seen[o]) { seen[o] = 1; if (grab(o)) { owner[k] = i; return true; } } }
      return false;
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < bound[i]; j++) { seen = new Uint8Array(n); seen[i] = 1; if (!grab(i)) return false; }
  } else {
    if (tokens.length > bound.reduce((s, b) => s + b, 0)) return false;
    const room = (i: number): boolean => { // make space for one more point on team i
      if (has[i] < bound[i]) return true;
      seen[i] = 1;
      for (const k of of[i]) if (owner[k] === i) { const o = tokens[k][0] === i ? tokens[k][1] : tokens[k][0]; if (!seen[o] && room(o)) { owner[k] = o; has[o]++; has[i]--; return true; } }
      return false;
    };
    for (let k = 0; k < tokens.length; k++) { let ok = false; for (const i of tokens[k]) { seen = new Uint8Array(n); if (room(i)) { owner[k] = i; has[i]++; ok = true; break; } } if (!ok) return false; }
  }
  // Exact.
  const b = Int32Array.from(bound), rest = Int32Array.from(deg);
  const go = (k: number): boolean => {
    if (kind === "need" ? !b.some(x => x > 0) : k === matches.length) return true;
    if (k === matches.length) return false;
    if (--budget.left < 0) return true; // out of time: say it might be possible
    const [i, j] = matches[k]; rest[i]--; rest[j]--;
    for (const [x, y] of b[i] >= b[j] ? [[3, 0], [1, 1], [0, 3]] : [[0, 3], [1, 1], [3, 0]]) {
      b[i] -= x; b[j] -= y;
      const fine = kind === "need" ? b[i] <= 3 * rest[i] && b[j] <= 3 * rest[j] : b[i] >= 0 && b[j] >= 0;
      if (fine && go(k + 1)) { b[i] += x; b[j] += y; rest[i]++; rest[j]++; return true; }
      b[i] += x; b[j] += y;
    }
    rest[i]++; rest[j]++;
    return false;
  };
  return go(0);
}

/** Visits every way to take `k` from a list, until one works. Each costs about as much as 20 steps of the search. */
function some<T>(from: T[], k: number, works: (set: T[]) => boolean, budget: { left: number }, start = 0, set: T[] = []): boolean {
  if (set.length === k) return works(set);
  for (let i = start; i <= from.length - (k - set.length); i++) { if ((budget.left -= 20) < 0) return true; set.push(from[i]); if (some(from, k, works, budget, i + 1, set)) { set.pop(); return true; } set.pop(); }
  return false;
}

/** Sure answers from points and wins alone. Anything that could rest on goals, or takes too long to rule out, is "open". */
function prove(rules: MlsRules, games: Game[], team: TeamId, goal: Goal, { voids = [], voidPoints = 0, bonus = 0, lean }: Suppose = {}): Status {
  const recs = mlsRecords(rules, games), k = target(rules, goal);
  for (const g of voids) for (const t of [g.home, g.away]) { const r = recs.get(t)!; r.gp++; if (voidPoints) { r.pts += 3; r.w++; } }
  const pool = (goal === "shield" ? mlsTeams(rules) : Object.values(rules.conferences).find(c => c.includes(team))!).filter(t => t !== team), inPool = new Set(pool);
  const left = games.filter(g => !g.outcome), togo = new Map<TeamId, number>();
  for (const g of left) for (const t of [g.home, g.away]) togo.set(t, (togo.get(t) ?? 0) + 1);
  const n = (t: TeamId) => togo.get(t) ?? 0, me = recs.get(team)!, low = me.pts + bonus, inner = left.filter(g => inPool.has(g.home) && inPool.has(g.away));

  // Clinched: we take nothing more. Can k rivals finish level or above together?
  const need = new Map(pool.map(t => { const r = recs.get(t)!, spare = low - r.pts, wins = r.w + Math.max(0, Math.min(n(t), Math.floor(spare / 3))); return [t, low + (lean === "clinched" || spare >= 0 && wins < me.w ? 1 : 0) - r.pts]; }));
  const there = pool.filter(t => need.get(t)! <= 0), able = pool.filter(t => need.get(t)! > 0 && need.get(t)! <= 3 * n(t)).sort((a, b) => need.get(a)! / n(a) - need.get(b)! / n(b));
  const together = (budget: { left: number }) => (set: TeamId[]): boolean => {
    const at = new Map(set.map((t, i) => [t, i])), want = set.map(t => need.get(t)! - 3 * n(t)), shared: [number, number][] = [];
    for (const g of inner) { const i = at.get(g.home), j = at.get(g.away); if (i !== undefined && j !== undefined) { shared.push([i, j]); want[i] += 3; want[j] += 3; } }
    return possible(want, shared, "need", budget);
  };
  const up = { left: STEPS };
  if (there.length < k && (there.length + able.length < k || !some(able, k - there.length, together(up), up))) return "clinched";
  if (lean === "clinched" && up.left < 0) return "clinched";

  // Eliminated: we win everything. Can all but k - 1 rivals be held level or below together?
  const top = me.pts + 3 * n(team) + bonus, topWins = me.w + n(team);
  const cap = new Map(pool.map(t => { const r = recs.get(t)!, spare = top - r.pts, fewest = r.w + Math.max(0, Math.ceil((spare - n(t)) / 2)); return [t, spare - (lean === "eliminated" || spare >= 0 && fewest > topWins ? 1 : 0)]; }));
  const past = pool.filter(t => cap.get(t)! < 0), busy = (t: TeamId) => inner.filter(g => g.home === t || g.away === t).length;
  const tight = pool.filter(t => cap.get(t)! >= 0 && cap.get(t)! < 3 * busy(t)).sort((a, b) => cap.get(a)! - cap.get(b)!);
  const down = { left: STEPS };
  const held = (free: TeamId[]): boolean => {
    const f = new Set(free), rest = tight.filter(t => !f.has(t)), at = new Map(rest.map((t, i) => [t, i]));
    // Only games between two tight teams force points on one of them. Anyone else can simply win.
    return possible(rest.map(t => cap.get(t)!), inner.flatMap((g): [number, number][] => { const i = at.get(g.home), j = at.get(g.away); return i !== undefined && j !== undefined ? [[i, j]] : []; }), "cap", down);
  };
  const spare = k - 1 - past.length;
  if (spare < 0 || !some(tight, Math.min(spare, tight.length), held, down)) return "eliminated";
  if (lean === "eliminated" && down.left < 0) return "eliminated";
  return "open";
}

/** Also answers for supposed results whose scores aren't known: those never settle a tie on goals. */
export function mlsStatus(rules: MlsRules, games: Game[], team: TeamId, goal: Goal = "playoffs", suppose?: Suppose): Status {
  if (!suppose && games.every(g => g.outcome)) return mlsFinishStatus(rules, mlsFinish(rules, mlsRecords(rules, games)).get(team)!, goal);
  return prove(rules, games, team, goal, suppose);
}
