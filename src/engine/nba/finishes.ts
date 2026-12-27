import { conditionsFor, smallest, type Need } from "../conditions.ts";
import { count, LIMIT, tableOf, type Finishes, type Table, type TeamFinishes } from "../finishes.ts";
import type { Status } from "../proof.ts";
import { search, type Scenarios } from "../scenarios.ts";
import type { Game, Outcome, TeamId } from "../types.ts";
import { nbaStatus } from "./proof.ts";
import { nbaConference, nbaRecords, regular, tiebreaker, type NbaRules } from "./rules.ts";

const TWO: Outcome[] = ["H", "A"], WIN: readonly Need[] = ["win"], UNLOCKS = Math.log2(LIMIT);
/** Every finish, seen two ways: `direct` marks who goes straight in, `playIn` who gets at least a play-in game. */
export interface NbaTable { direct: Table; playIn: Table }

/** Unplayed games that could still change who goes straight in or who reaches the play-in. */
export function nbaGamesThatMatter(rules: NbaRules, all: Game[], conference: string): { games: Game[]; open: TeamId[] } {
  const games = regular(all), teams = Object.values(rules.conferences[conference]).flat(), recs = nbaRecords(rules, games), left = games.filter(g => !g.outcome);
  const open = teams.filter(t => nbaStatus(rules, games, t, "direct") === "open" || nbaStatus(rules, games, t, "playIn") === "open"), low = (t: TeamId) => recs.get(t)!.w, top = (t: TeamId) => low(t) + left.filter(g => g.home === t || g.away === t).length;
  const involved = new Set(teams.filter(t => open.some(o => low(t) <= top(o) && top(t) >= low(o))));
  return { games: left.filter(g => involved.has(g.home) || involved.has(g.away)), open };
}

/** A place that rests on point difference, a drawing, or games left out counts for neither side. */
export function nbaEnumerate(rules: NbaRules, all: Game[], conference: string, limit = LIMIT): NbaTable | null {
  const games = regular(all), { games: play, open } = nbaGamesThatMatter(rules, games, conference), n = play.length, total = 2 ** n;
  if (!open.length || total > limit) return null;
  const recs = nbaRecords(rules, games), T = recs.size, base = new Uint8Array(T * T), beat = new Uint8Array(T * T), k = tiebreaker(rules, beat), { id, rate } = k, c = Object.keys(rules.conferences).indexOf(conference), conf = k.conferences[c];
  for (const g of games) if (g.outcome) { const h = id.get(g.home)!, a = id.get(g.away)!; base[g.outcome === "H" ? h * T + a : a * T + h]++; }
  const out = games.filter(g => !g.outcome && !play.includes(g)), wins = k.teams.map(t => recs.get(t)!.w), top = k.teams.map((t, i) => wins[i] + games.filter(g => !g.outcome && (g.home === t || g.away === t)).length), tenth = (l: number[]) => l.sort((a, b) => b - a)[Math.min(rules.playIn, l.length) - 1];
  k.conferences.forEach((l, i) => { const lo = tenth(l.map(t => wins[t])), hi = tenth(l.map(t => top[t])); k.vague[i] = l.some(t => out.some(g => id.get(g.home) === t || id.get(g.away) === t) && wins[t] <= hi && top[t] >= lo) ? 1 : 0; });
  const words = Math.ceil(total / 32), goals = [rules.direct, rules.playIn], ids = open.map(t => id.get(t)!), bits = goals.map(() => [0, 1].map(() => ids.map(() => new Uint32Array(words))));
  const home = play.map(g => id.get(g.home)!), away = play.map(g => id.get(g.away)!), won = Int32Array.from(wins), lo = new Int32Array(T), hi = new Int32Array(T), done = new Uint8Array(T);

  /** Best and worst place for each of a level group, given how many are ahead. */
  const place = (group: number[], above: number, code: number) => {
    beat.set(base); for (let i = 0; i < n; i++) beat[code >>> i & 1 ? away[i] * T + home[i] : home[i] * T + away[i]]++;
    for (let t = 0; t < T; t++) rate[t] = won[t];
    k.reset();
    let maybe: number[][] | null = null;
    const go = (pick: number[]) => {
      const titles = new Uint8Array(T), order: number[][] = [];
      k.split(group, () => { maybe ??= k.champions(c, null); maybe.forEach((m, d) => { titles[m[pick[d] ?? 0]] = 1; }); return titles; }, null, order);
      let at = above; for (const g of order) { for (const t of g) { lo[t] = Math.min(lo[t], at + 1); hi[t] = Math.max(hi[t], at + g.length); } at += g.length; }
    };
    for (const t of group) { lo[t] = 99; hi[t] = 0; }
    go([]);
    const several = maybe as number[][] | null;
    if (several?.some(m => m.length > 1)) { const each = (pick: number[]): void => { if (pick.length === several.length) go(pick); else for (let i = 0; i < several[pick.length].length; i++) each([...pick, i]); }; each([]); }
  };
  for (let code = 0; code < total; code++) {
    won.set(wins); done.fill(0);
    for (let i = 0; i < n; i++) won[code >>> i & 1 ? away[i] : home[i]]++;
    for (let j = 0; j < ids.length; j++) {
      const t = ids[j];
      if (!done[t]) {
        let above = 0, level = 0; const v = won[t];
        for (const o of conf) if (won[o] > v) above++; else if (won[o] === v) level++;
        lo[t] = above + 1; hi[t] = above + level;
        if (goals.some(g => above < g && above + level > g)) { const group = conf.filter(o => won[o] === v); place(group, above, code); for (const o of group) done[o] = 1; }
      }
      const w = code >>> 5, bit = 1 << (code & 31);
      for (let g = 0; g < 2; g++) if (hi[t] <= goals[g]) bits[g][0][j][w] |= bit; else if (lo[t] > goals[g]) bits[g][1][j][w] |= bit;
    }
  }
  const table = (g: number) => tableOf(play, TWO, new Map(open.map((t, j) => [t, bits[g][0][j]])), new Map(open.map((t, j) => [t, bits[g][1][j]])));
  return { direct: table(0), playIn: table(1) };
}

export function nbaFinishes(rules: NbaRules, games: Game[], conference: string, table = nbaEnumerate(rules, games, conference)): Finishes {
  const gamesThatMatter = nbaGamesThatMatter(rules, games, conference).games.length;
  if (!table) return { gamesThatMatter, unlocksAt: UNLOCKS };
  const { direct, playIn } = table, total = direct.total, all = direct.games.flatMap(g => conditionsFor(g, undefined, WIN)), most = total > 1e5 ? 3 : 4;
  const ways = (t: Table, bits: Uint32Array, n: number) => n && n < total ? smallest(all, s => t.holds(s, bits), most).filter(s => s.length).slice(0, 8) : [];
  return { gamesThatMatter, unlocksAt: UNLOCKS, total, teams: Object.fromEntries([...direct.made].map(([t, straight]): [TeamId, TeamFinishes] => {
    const gone = playIn.missed.get(t)!, some = playIn.made.get(t)!, not = direct.missed.get(t)!, a = count(straight), b = count(gone), least = count(some), mid = count(some.map((x, i) => x & not[i]));
    return [t, { in: a, out: b, unclear: total - a - b - mid, waysIn: ways(direct, straight, a), waysOut: ways(playIn, gone, b), playIn: { count: mid, ways: ways(playIn, some, least) } }];
  })) };
}

/** What a night could settle: a place in the bracket, at least the play-in, or the end of the season. */
export function nbaScenarios(rules: NbaRules, games: Game[], date: string, team: TeamId, table?: NbaTable | null): Scenarios {
  const reg = regular(games);
  if (reg.every(g => g.outcome)) return playInNight(rules, games, date, team);
  const points = nbaRecords(rules, reg), conference = nbaConference(rules, team), ask = (goal: "direct" | "playIn") => search({ conference, points, win: 1, half: 41, status: () => nbaStatus(rules, reg, team, goal), supposed: (g, s) => nbaStatus(rules, g, team, goal, s), needs: WIN, toClinch: WIN, toGoOut: WIN }, reg, date, team, table?.[goal]);
  const six = ask("direct"), ten = ask("playIn"), state = (goal: "direct" | "playIn"): Status => {
    const s = nbaStatus(rules, reg, team, goal), t = table?.[goal], all = (m: Map<string, Uint32Array>) => count(m.get(team)!) === t!.total;
    return s !== "open" || !t?.made.has(team) ? s : all(t.made) ? "clinched" : all(t.missed) ? "eliminated" : "open";
  }, a = state("direct"), b = state("playIn");
  return { clinch: six.clinch, eliminate: ten.eliminate, magic: six.magic, quiet: (six.quiet || a !== "open") && (ten.quiet || b !== "open") && (a === "open" || b === "open"), playIn: { clinch: ten.clinch, magic: ten.magic, ...(a === "eliminated" && b === "clinched" ? { locked: true as const } : {}) } };
}

/** In the play-in only a team's own game matters. */
function playInNight(rules: NbaRules, games: Game[], date: string, team: TeamId): Scenarios {
  const g = games.find(g => g.playIn && !g.outcome && g.date === date && (g.home === team || g.away === team)), none = { clinch: [], eliminate: [], magic: null, quiet: false };
  if (nbaStatus(rules, games, team) !== "open") return none;
  if (!g) return { ...none, quiet: true };
  const after = (won: boolean): Status => nbaStatus(rules, games.map(x => x === g ? { ...g, outcome: won === (g.home === team) ? "H" : "A" } : x), team), foe = g.home === team ? g.away : g.home;
  const clinch = after(true) === "clinched", out = after(false) === "eliminated";
  return { clinch: clinch ? [conditionsFor(g, [team], WIN)] : [], eliminate: out ? [conditionsFor(g, [foe], WIN)] : [], magic: null, quiet: !clinch && !out };
}
