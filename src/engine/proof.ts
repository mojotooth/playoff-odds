import { records } from "./record.ts";
import { allTeams, finish, type NhlRules } from "./rules/nhl.ts";
import type { Game, TeamId } from "./types.ts";

export type Status = "clinched" | "eliminated" | "open";

/** Can `need[i]` tokens be handed to each player, when each match (a pair) has one token for either side? */
export function assignable(need: number[], matches: [number, number][]): boolean {
  if (need.reduce((a, b) => a + b, 0) > matches.length) return false;
  const owner = new Int16Array(matches.length).fill(-1), of = need.map((_, i) => matches.flatMap((m, k) => m[0] === i || m[1] === i ? [k] : []));
  let seen: Uint8Array;
  const grab = (i: number): boolean => {
    for (const k of of[i]) if (owner[k] < 0) { owner[k] = i; return true; }
    for (const k of of[i]) if (owner[k] !== i && !seen[owner[k]]) {
      const other = owner[k]; seen[other] = 1;
      if (grab(other)) { owner[k] = i; return true; }
    }
    return false;
  };
  return need.every((c, i) => { for (let j = 0; j < c; j++) { seen = new Uint8Array(need.length); seen[i] = 1; if (!grab(i)) return false; } return true; });
}

/** Does every match have a winner without anyone going over their cap? */
export function placeable(cap: number[], matches: [number, number][]): boolean {
  const won: number[][] = cap.map(() => []), at = new Int16Array(matches.length).fill(-1);
  let seen: Uint8Array;
  const place = (k: number): boolean => {
    for (const i of matches[k]) {
      if (seen[i]) continue;
      seen[i] = 1;
      if (won[i].length < cap[i]) { won[i].push(k); at[k] = i; return true; }
      for (const other of [...won[i]]) if (place(other)) { won[i] = won[i].filter(x => x !== other); won[i].push(k); at[k] = i; return true; }
    }
    return false;
  };
  return matches.every((_, k) => { seen = new Uint8Array(cap.length); return place(k); });
}

export function* choose<T>(from: T[], k: number, start = 0): Generator<T[]> {
  if (k === 0) { yield []; return; }
  for (let i = start; i <= from.length - k; i++) for (const rest of choose(from, k - 1, i + 1)) yield [from[i], ...rest];
}

/** For asking about nights that haven't happened: games counted as played with `voidPoints` to each side, and points the team is given. */
export interface Suppose { voids?: Game[]; voidPoints?: number; bonus?: number; /** Lean toward this answer wherever ties or time leave doubt. Not getting it even then proves it can't happen. */ lean?: "clinched" | "eliminated" }
interface Shape { spots: number; wild: number }

/**
 * Points-first proof. Every simplification errs toward "open", so a "clinched" or
 * "eliminated" is always true but can come a little later than the league's own call.
 */
function prove(rules: NhlRules, games: Game[], team: TeamId, shape: Shape, { voids = [], voidPoints = 0, bonus = 0, lean }: Suppose = {}): Status {
  const recs = records(allTeams(rules), games);
  for (const g of voids) for (const t of [g.home, g.away]) { const r = recs.get(t)!; r.gp++; r.pts += voidPoints; if (voidPoints) r.rw++; }
  recs.get(team)!.pts += bonus;
  const divisions = Object.values(Object.values(rules.conferences).find(c => Object.values(c).some(d => d.includes(team)))!);
  const mine = divisions.find(d => d.includes(team))!.filter(t => t !== team), theirs = divisions.filter(d => !d.includes(team)).flat();
  const left = games.filter(g => !g.outcome), rivals = new Set([...mine, ...theirs]), D = shape.spots, W = shape.wild;
  const togo = new Map<TeamId, number>();
  for (const g of left) for (const t of [g.home, g.away]) togo.set(t, (togo.get(t) ?? 0) + 1);
  const inner = left.filter(g => rivals.has(g.home) && rivals.has(g.away));
  const me = recs.get(team)!, max = (t: TeamId) => recs.get(t)!.pts + 2 * (togo.get(t) ?? 0);

  // Level on points: fewer games played decides first, then regulation wins.
  const extraGames = (t: TeamId) => recs.get(t)!.gp + (togo.get(t) ?? 0) - me.gp - (togo.get(team) ?? 0);
  const losesTie = (t: TeamId) => extraGames(t) > 0 || extraGames(t) === 0 && recs.get(t)!.rw + (togo.get(t) ?? 0) < me.rw;
  const winsTie = (t: TeamId) => extraGames(t) < 0 || extraGames(t) === 0 && recs.get(t)!.rw > me.rw + (togo.get(team) ?? 0);

  // Clinched: we lose everything left. Can enough rivals finish level or ahead at once?
  const target = new Map([...rivals].map(t => { return [t, me.pts + (lean === "clinched" || losesTie(t) ? 1 : 0)]; }));
  const already = (l: TeamId[]) => l.filter(t => recs.get(t)!.pts >= target.get(t)!), could = (l: TeamId[]) => l.filter(t => recs.get(t)!.pts < target.get(t)! && max(t) >= target.get(t)!);
  const together = (set: TeamId[]): boolean => {
    const at = new Map(set.map((t, i) => [t, i])), shared: [number, number][] = [];
    const got = set.map(t => recs.get(t)!.pts + 2 * (togo.get(t) ?? 0));
    for (const g of inner) { const i = at.get(g.home), j = at.get(g.away); if (i !== undefined && j !== undefined) { shared.push([i, j]); got[i]--; got[j]--; } }
    return assignable(set.map((t, i) => Math.max(0, target.get(t)! - got[i])), shared);
  };
  const [a0, b0, a1, b1] = [already(mine), already(theirs), could(mine), could(theirs)];
  // Likeliest first, so an open race is recognised at once.
  a1.sort((x, y) => max(y) - max(x)); b1.sort((x, y) => max(y) - max(x));
  const canMiss = () => {
    for (let x = 0; x <= W; x++) {
      const a = Math.max(0, D + x - a0.length), b = x === W ? 0 : Math.max(0, D + W - x - b0.length);
      if (a > a1.length || b > b1.length) continue;
      for (const p of choose(a1, a)) if (a === 0 || together(p)) for (const q of choose(b1, b)) if (together([...p, ...q])) return true;
    }
    return false;
  };
  if (!canMiss()) return "clinched";

  // Eliminated: we win everything left. Can the rest be held level or below, letting only so many past?
  const top = max(team);
  const cap = new Map([...rivals].map(t => { const r = recs.get(t)!; return [t, Math.floor((top - r.pts - (lean === "eliminated" || winsTie(t) ? 1 : 0)) / 2)]; }));
  const past = (l: TeamId[]) => l.filter(t => cap.get(t)! < 0), loose = (l: TeamId[]) => l.filter(t => cap.get(t)! >= 0 && cap.get(t)! < inner.filter(g => g.home === t || g.away === t).length);
  const [pa, pb, la, lb] = [past(mine), past(theirs), loose(mine), loose(theirs)], pastAll = new Set([...pa, ...pb]);
  la.sort((x, y) => cap.get(x)! - cap.get(y)!); lb.sort((x, y) => cap.get(x)! - cap.get(y)!);
  const held = (free: TeamId[]): boolean => {
    const f = new Set(free), tight = [...la, ...lb].filter(t => !f.has(t)), at = new Map(tight.map((t, i) => [t, i]));
    // Only games between two tight teams force points on one of them; anyone else can simply win.
    const forced = inner.flatMap((g): [number, number][] => { const i = at.get(g.home), j = at.get(g.away); return i !== undefined && j !== undefined && !pastAll.has(g.home) ? [[i, j]] : []; });
    return placeable(tight.map(t => cap.get(t)!), forced);
  };
  const canMakeIt = () => {
    const options: [number, number][] = [[D - 1, theirs.length]];
    for (let x = 0; x < W; x++) options.push([D + x, D + W - 1 - x]);
    for (const [a, b] of options) {
      const fa = a - pa.length, fb = b - pb.length;
      if (fa < 0 || fb < 0) continue;
      for (const p of choose(la, Math.min(fa, la.length))) for (const q of choose(lb, Math.min(fb, lb.length))) if (held([...p, ...q])) return true;
    }
    return false;
  };
  return canMakeIt() ? "open" : "eliminated";
}

const settled = (rules: NhlRules, games: Game[]) => games.every(g => g.outcome) ? finish(rules, records(allTeams(rules), games), games) : null;

export function playoffStatus(rules: NhlRules, games: Game[], team: TeamId): Status {
  const f = settled(rules, games)?.get(team);
  if (f) return f.undecided ? "open" : f.in ? "clinched" : "eliminated";
  return prove(rules, games, team, { spots: rules.divisionSpots, wild: rules.wildCards });
}

/** Like playoffStatus, for supposed results whose scores aren't known: never relies on goals. */
export function supposedStatus(rules: NhlRules, games: Game[], team: TeamId, suppose?: Suppose): Status {
  if (!suppose && games.every(g => g.outcome)) {
    // "Overtime" may still end in a shootout, which earns no regulation-or-overtime win. Try both wherever that could split a tie.
    const recs = records(allTeams(rules), games), level = (a: TeamId, b: TeamId) => a !== b && recs.get(a)!.pts === recs.get(b)!.pts && recs.get(a)!.rw === recs.get(b)!.rw;
    const winner = (g: Game) => g.outcome![0] === "H" ? g.home : g.away, conf = Object.values(rules.conferences).map(c => Object.values(c).flat()).find(c => c.includes(team))!;
    const unsure = games.flatMap((g, i) => g.homeGoals === undefined && g.outcome![1] === "O" && conf.includes(winner(g)) && conf.some(t => level(t, winner(g))) ? [i] : []);
    if (unsure.length > 8) return "open";
    let seen = 0;
    for (let v = 0; v < 2 ** unsure.length; v++) {
      const end = games.map((g, i) => { const k = unsure.indexOf(i); return k >= 0 && v >> k & 1 ? { ...g, outcome: `${g.outcome![0]}S` as Game["outcome"] } : g; });
      const f = finish(rules, records(allTeams(rules), end), end, false).get(team)!;
      seen |= f.undecided ? 3 : f.in ? 1 : 2;
    }
    return seen === 1 ? "clinched" : seen === 2 ? "eliminated" : "open";
  }
  return prove(rules, games, team, { spots: rules.divisionSpots, wild: rules.wildCards }, suppose);
}

export function divisionStatus(rules: NhlRules, games: Game[], team: TeamId): Status {
  const f = settled(rules, games)?.get(team);
  if (f) return f.spotUndecided ? "open" : f.spot === "D1" ? "clinched" : "eliminated";
  return prove(rules, games, team, { spots: 1, wild: 0 });
}
