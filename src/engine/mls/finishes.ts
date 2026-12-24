import { conditionsFor, SOCCER } from "../conditions.ts";
import { LIMIT, summary, tableOf, type Finishes, type Table } from "../finishes.ts";
import { search, type Scenarios } from "../scenarios.ts";
import type { Game, Outcome, TeamId } from "../types.ts";
import { mlsStatus } from "./proof.ts";
import { mlsRecords, versus, type MlsRec, type MlsRules } from "./rules.ts";

const THREE: Outcome[] = ["H", "D", "A"], UNLOCKS = Math.floor(Math.log(LIMIT) / Math.log(3) + 1e-9);

/** Unplayed games that could still change who gets in, as for hockey. */
export function mlsGamesThatMatter(rules: MlsRules, games: Game[], conference: string): { games: Game[]; open: TeamId[] } {
  const teams = rules.conferences[conference], recs = mlsRecords(rules, games), left = games.filter(g => !g.outcome);
  const open = teams.filter(t => mlsStatus(rules, games, t) === "open"), pts = (t: TeamId) => recs.get(t)!.pts, top = (t: TeamId) => pts(t) + 3 * left.filter(g => g.home === t || g.away === t).length;
  const involved = new Set(teams.filter(t => open.some(o => pts(t) <= top(o) && top(t) >= pts(o))));
  return { games: left.filter(g => involved.has(g.home) || involved.has(g.away)), open };
}

/** Home, draw or away in every game that matters. A place that rests on goals counts for neither side, unless no score could change it. */
export function mlsEnumerate(rules: MlsRules, games: Game[], conference: string, limit = LIMIT): Table | null {
  const { games: play, open } = mlsGamesThatMatter(rules, games, conference), n = play.length, total = 3 ** n;
  if (!open.length || total > limit) return null;
  const recs = mlsRecords(rules, games), teams = [...rules.conferences[conference]], at = new Map(teams.map((t, i) => [t, i])), T = teams.length, words = Math.ceil(total / 32);
  const blank = () => new Map(open.map(t => [t, new Uint32Array(words)])), made = blank(), missed = blank(), ids = open.map(t => at.get(t)!), inBits = open.map(t => made.get(t)!), outBits = open.map(t => missed.get(t)!);
  const home = play.map(g => at.get(g.home) ?? -1), away = play.map(g => at.get(g.away) ?? -1), pick = new Uint8Array(n);
  // Points and wins in one number; the rest only matters between teams level on both.
  const base = Int32Array.from(teams, t => recs.get(t)!.pts * 64 + recs.get(t)!.w), key = new Int32Array(T), WIN = 3 * 64 + 1;
  const busy = teams.map(t => games.some(g => !g.outcome && !play.includes(g) && (g.home === t || g.away === t))); // still has a game that was left out
  const spread = (i: number): MlsRec => {
    const r = { ...recs.get(teams[i])!, pts: 0, w: 0 };
    if (busy[i]) { r.gdLo = -Infinity; r.gdHi = Infinity; r.goalsKnown = false; }
    for (let k = 0; k < n; k++) { const h = home[k] === i, a = away[k] === i; if (!h && !a) continue; r.goalsKnown = false; const won = pick[k] === (h ? 0 : 2); if (pick[k] !== 1) { if (won) { r.gdLo++; r.gdHi = Infinity; } else { r.gdHi--; r.gdLo = -Infinity; } } }
    return r;
  };
  for (let code = 0; code < total; code++) {
    key.set(base);
    for (let i = 0, q = code; i < n; i++, q = q / 3 | 0) { const o = pick[i] = q % 3, h = home[i], a = away[i]; if (o === 1) { if (h >= 0) key[h] += 64; if (a >= 0) key[a] += 64; } else if (o === 0) { if (h >= 0) key[h] += WIN; } else if (a >= 0) key[a] += WIN; }
    for (let j = 0; j < ids.length; j++) {
      const t = ids[j]; let above = 0, level = 0;
      for (let o = 0; o < T; o++) if (o !== t) { if (key[o] > key[t]) above++; else if (key[o] === key[t]) level++; }
      if (level && above < rules.places && above + level >= rules.places) {
        const me = spread(t); let sure = 0, unsure = 0;
        for (let o = 0; o < T; o++) if (o !== t && key[o] === key[t]) { const v = versus(spread(o), me); if (v > 0) sure++; else if (!v) unsure++; }
        above += sure; level = unsure;
      }
      if (above + level < rules.places) inBits[j][code >>> 5] |= 1 << (code & 31); else if (above >= rules.places) outBits[j][code >>> 5] |= 1 << (code & 31);
    }
  }
  return tableOf(play, THREE, made, missed);
}

export function mlsFinishes(rules: MlsRules, games: Game[], conference: string, table = mlsEnumerate(rules, games, conference)): Finishes {
  return summary(table, mlsGamesThatMatter(rules, games, conference).games.length, UNLOCKS, g => conditionsFor(g, undefined, SOCCER), table && table.total > 1e5 ? 3 : 4);
}

export function mlsScenarios(rules: MlsRules, games: Game[], date: string, team: TeamId, table?: Table | null): Scenarios {
  return search({
    conference: Object.values(rules.conferences).find(c => c.includes(team))!, points: mlsRecords(rules, games), win: 3, half: 7,
    status: () => mlsStatus(rules, games, team), supposed: (g, s) => mlsStatus(rules, g, team, "playoffs", s),
    needs: SOCCER, toClinch: SOCCER, toGoOut: SOCCER,
  }, games, date, team, table);
}
