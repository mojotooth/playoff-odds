import { allowed, conditionsFor, smallest, type Condition } from "./conditions.ts";
import { fastLeague, OUT, PT, ROW, RW } from "./fast.ts";
import { playoffStatus } from "./proof.ts";
import { records } from "./record.ts";
import { finish, type NhlRules } from "./rules/nhl.ts";
import type { Game, Outcome, TeamId } from "./types.ts";

export interface TeamFinishes { in: number; out: number; unclear: number; waysIn: Condition[][]; waysOut: Condition[][]; /** Where some places only reach a play-in: how many finishes land there, and ways to be sure of at least that. `in` then means straight in. */ playIn?: { count: number; ways: Condition[][] } }
export interface Finishes { gamesThatMatter: number; unlocksAt: number; total?: number; teams?: Record<TeamId, TeamFinishes> }
/** Every combination of the games that matter, one bit per combination. */
export interface Table { games: Game[]; /** Results counted per game. */ results: number; total: number; made: Map<TeamId, Uint32Array>; missed: Map<TeamId, Uint32Array>; holds(set: Condition[], bits: Uint32Array): boolean }

/** About a million: ten games with four results each. */
export const LIMIT = 4 ** 10;
const FOUR: Outcome[] = ["H", "HO", "AO", "A"], CODE = [0, 1, 4, 3]; // positions in OUTCOMES

/** Unplayed games that could still change who gets in. A team clear of every undecided one, above or below, can't. */
export function gamesThatMatter(rules: NhlRules, games: Game[], conference: string): { games: Game[]; open: TeamId[] } {
  const teams = Object.values(rules.conferences[conference]).flat(), recs = records(Object.values(rules.conferences).flatMap(c => Object.values(c).flat()), games), left = games.filter(g => !g.outcome);
  const open = teams.filter(t => playoffStatus(rules, games, t) === "open"), top = (t: TeamId) => recs.get(t)!.pts + 2 * left.filter(g => g.home === t || g.away === t).length;
  const involved = new Set(teams.filter(t => open.some(o => recs.get(t)!.pts <= top(o) && top(t) >= recs.get(o)!.pts)));
  return { games: left.filter(g => involved.has(g.home) || involved.has(g.away)), open };
}

export function enumerate(rules: NhlRules, games: Game[], conference: string, limit = LIMIT): Table | null {
  const { games: play, open } = gamesThatMatter(rules, games, conference), n = play.length, total = 4 ** n;
  if (!open.length || total > limit) return null;
  let unbroken = false;
  const L = fastLeague(rules, games, () => () => { unbroken = true; return 0; });
  const c = Object.keys(rules.conferences).indexOf(conference), spot = new Uint8Array(L.T), words = Math.ceil(total / 32), blank = () => new Map(open.map(t => [t, new Uint32Array(words)]));
  const made = blank(), missed = blank(), ids = open.map(t => L.id.get(t)!), madeBits = open.map(t => made.get(t)!), missedBits = open.map(t => missed.get(t)!);
  const home = play.map(g => L.id.get(g.home)!), away = play.map(g => L.id.get(g.away)!), where = play.map(g => L.at.get(g)!), picks = new Uint8Array(n);
  const rows = Object.values(rules.conferences[conference]).flat().map(t => L.id.get(t)!), rest = games.filter(g => g.outcome), only: NhlRules = { ...rules, conferences: { [conference]: rules.conferences[conference] } };

  // Two teams level on points and regulation wins can be split by who won in overtime and who in a shootout, so
  // both are tried. A tie that reaches goals goes to the full rules, which say whether it matters.
  const verdict = new Uint8Array(open.length); // 1 in, 2 out, 3 both or undecided
  const settle = (variant: Outcome[]) => {
    unbroken = false;
    L.place(c, spot);
    if (!unbroken) { for (let i = 0; i < ids.length; i++) verdict[i] |= spot[ids[i]] !== OUT ? 1 : 2; return; }
    const all = [...rest, ...play.map((g, i): Game => ({ ...g, outcome: variant[i] }))], f = finish(only, records(L.teams, all), all, false);
    open.forEach((t, i) => { const x = f.get(t)!; verdict[i] |= x.undecided ? 3 : x.in ? 1 : 2; });
  };
  const careful = (code: number, late: number[]) => {
    verdict.fill(0);
    const key = L.key.slice();
    for (let v = 0; v < 2 ** late.length; v++) {
      L.key.set(key);
      const variant = Array.from(picks, o => FOUR[o]);
      late.forEach((i, k) => { if (v >> k & 1) { const h = picks[i] < 2; L.key[h ? home[i] : away[i]] -= ROW; variant[i] = h ? "HS" : "AS"; } });
      settle(variant);
    }
    verdict.forEach((x, i) => { if (x === 1) madeBits[i][code >>> 5] |= 1 << (code & 31); if (x === 2) missedBits[i][code >>> 5] |= 1 << (code & 31); });
  };
  const level = new Map<number, number[]>(), isOpen = new Uint8Array(L.T);
  for (const i of ids) isOpen[i] = 1;
  for (let code = 0; code < total; code++) {
    L.key.set(L.base);
    let late = false;
    for (let i = 0, q = code; i < n; i++, q >>>= 2) {
      const o = picks[i] = q & 3, h = o < 2, how = o === 1 || o === 2 ? 1 : 0;
      L.result[where[i]] = CODE[o];
      L.key[h ? home[i] : away[i]] += L.winAdd[how];
      if (how) { L.key[h ? away[i] : home[i]] += PT; late = true; }
    }
    unbroken = false;
    L.place(c, spot);
    const split: number[] = [];
    if (late) {
      level.clear();
      for (const t of rows) { const k = Math.floor(L.key[t] / RW), l = level.get(k); if (l) l.push(t); else level.set(k, [t]); }
      for (const l of level.values()) if (l.length > 1 && l.some(t => isOpen[t])) for (let i = 0; i < n; i++) if ((picks[i] === 1 || picks[i] === 2) && l.includes(picks[i] === 1 ? home[i] : away[i])) split.push(i);
    }
    if (unbroken || split.length) { careful(code, split); continue; }
    for (let i = 0; i < ids.length; i++) (spot[ids[i]] !== OUT ? madeBits : missedBits)[i][code >>> 5] |= 1 << (code & 31);
  }

  return tableOf(play, FOUR, made, missed);
}

/** `made` and `missed` hold one bit per combination; game i's result is digit i of the combination, counting in `results`. */
export function tableOf(play: Game[], results: Outcome[], made: Map<TeamId, Uint32Array>, missed: Map<TeamId, Uint32Array>): Table {
  const total = results.length ** play.length, words = Math.ceil(total / 32), masks = new Map<string, Uint32Array>();
  const mask = (x: Condition) => {
    const k = x.gameId + x.team + x.needs;
    let m = masks.get(k);
    if (!m) {
      masks.set(k, m = new Uint32Array(words));
      const i = play.findIndex(g => g.id === x.gameId), ok = results.map(o => allowed(x, play[i]).includes(o)), run = results.length ** i;
      for (let code = 0; code < total;) for (const yes of ok) { const end = code + run; if (yes) for (; code < end; code++) m[code >>> 5] |= 1 << (code & 31); else code = end; }
    }
    return m;
  };
  const holds = (set: Condition[], bits: Uint32Array) => {
    const m = set.map(mask);
    for (let w = 0; w < words; w++) { let x = w === words - 1 && total % 32 ? 2 ** (total % 32) - 1 : -1; for (const y of m) x &= y[w]; if (x & ~bits[w]) return false; }
    return true;
  };
  return { games: play, results: results.length, total, made, missed, holds };
}

export const count = (b: Uint32Array) => { let n = 0; for (let x of b) { while (x) { x &= x - 1; n++; } } return n; };

export function finishes(rules: NhlRules, games: Game[], conference: string, table = enumerate(rules, games, conference), limit = LIMIT): Finishes {
  const matter = gamesThatMatter(rules, games, conference).games.length, unlocksAt = Math.floor(Math.log(limit) / Math.log(4) + 1e-9);
  return summary(table, matter, unlocksAt, g => conditionsFor(g, undefined, ["win", "regWin"]).concat(conditionsFor(g, undefined, ["point"])));
}

export function summary(table: Table | null, gamesThatMatter: number, unlocksAt: number, conditions: (g: Game) => Condition[], most = 4): Finishes {
  if (!table) return { gamesThatMatter, unlocksAt };
  const all = table.games.flatMap(conditions);
  const teams = Object.fromEntries([...table.made].map(([t, made]): [TeamId, TeamFinishes] => {
    const missed = table.missed.get(t)!, a = count(made), b = count(missed);
    return [t, { in: a, out: b, unclear: table.total - a - b, waysIn: a ? smallest(all, s => table.holds(s, made), most).filter(s => s.length).slice(0, 8) : [], waysOut: b ? smallest(all, s => table.holds(s, missed), most).filter(s => s.length).slice(0, 8) : [] }];
  }));
  return { gamesThatMatter, unlocksAt, total: table.total, teams };
}
