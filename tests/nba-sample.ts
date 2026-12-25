import { rng } from "../src/engine/rng.ts";
import { nbaTeams, type NbaRules } from "../src/engine/nba/rules.ts";
import type { Game } from "../src/engine/types.ts";
import { nbaPast } from "./nba-past.ts";
/** Last season's real schedule with made-up results for the first `share` of it. */
export function nbaSample(seed: number, share: number): Game[] {
  const r = rng(seed), games = nbaPast("2025-26").games.filter(g => !g.playIn), cut = Math.round(games.length * share);
  return games.map(({ id, date, home, away }, i) => { if (i >= cut) return { id, date, home, away }; const m = 1 + Math.floor(r() * 20), h = r() < 0.55; return { id, date, home, away, outcome: h ? "H" : "A", homeGoals: 100 + (h ? m : 0), awayGoals: 100 + (h ? 0 : m) }; });
}
export const tiny = (direct: number, playIn: number, two = true): NbaRules => ({ season: "x", start: "", end: "", direct, playIn, conferences: { C: { N: ["A", "B", "C"], S: ["D", "E", "F"] }, ...(two ? { D: { X: ["P", "Q", "R", "S"] } } : {}) } });
/** A small league: mostly played, `left` games open. */
export function tinyLeague(rules: NbaRules, seed: number, left: number, tonight = left): Game[] {
  const r = rng(seed), teams = nbaTeams(rules), games: Game[] = [];
  for (let round = 0; round < 7; round++) { const l = [...teams]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } for (let i = 0; i + 1 < l.length; i += 2) games.push({ id: `g${games.length}`, date: "2026-11-01", home: l[i], away: l[i + 1] }); }
  const n = games.length - left;
  return games.map((g, i) => { if (i >= n) return { ...g, date: i - n < tonight ? "2026-11-02" : "2026-11-03" }; const m = 1 + Math.floor(r() * 9), h = r() < 0.5; return { ...g, outcome: h ? "H" : "A", homeGoals: h ? 100 + m : 100, awayGoals: h ? 100 : 100 + m }; });
}
