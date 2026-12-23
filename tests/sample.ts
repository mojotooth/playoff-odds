import { rng } from "../src/engine/rng.ts";
import type { NhlRules } from "../src/engine/rules/nhl.ts";
import { OUTCOMES, type Game } from "../src/engine/types.ts";
/** Balanced 84-game schedule with the first `played` share of games decided at random. */
export function sampleSeason(rules: NhlRules, seed: number, played: number): Game[] {
  const r = rng(seed), t = Object.values(rules.conferences).flatMap((c, i) => Object.values(c).flatMap((d, j) => d.map(id => ({ id, i, j }))));
  const pairs: [string, string][] = [];
  for (let a = 0; a < t.length; a++) for (let b = a + 1; b < t.length; b++) {
    const n = t[a].i !== t[b].i ? 2 : t[a].j === t[b].j ? 4 : 3;
    for (let k = 0; k < n; k++) pairs.push((k + (n === 3 ? a + b : 0)) % 2 ? [t[a].id, t[b].id] : [t[b].id, t[a].id]);
  }
  for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  return pairs.map(([home, away], i) => {
    const g: Game = { id: String(i), date: new Date(Date.UTC(2026, 8, 29) + Math.floor(i / 7) * 864e5).toISOString().slice(0, 10), home, away };
    if (i < played * pairs.length) {
      g.outcome = OUTCOMES[Math.floor(r() * 6)]; const lo = Math.floor(r() * 4), hi = lo + 1 + (g.outcome[1] ? 0 : Math.floor(r() * 3));
      [g.homeGoals, g.awayGoals] = g.outcome[0] === "H" ? [hi, lo] : [lo, hi];
    }
    return g;
  });
}
