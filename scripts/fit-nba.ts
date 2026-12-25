// Chooses the NBA strength model's numbers from three past seasons, then checks them on a fourth.
import { writeFileSync } from "node:fs";
import { nbaFinish, NBA_RULES, playInState, regular } from "../src/engine/nba/rules.ts";
import { simulateNba } from "../src/engine/nba/simulate.ts";
import { asOf } from "../src/engine/record.ts";
import type { Params } from "../src/engine/strength.ts";
import { NBA_PAST, nbaPast } from "../tests/nba-past.ts";

const data = NBA_PAST.map(s => {
  const d = new Map<string, number>(), n = new Map<string, number>(), v = (m: Map<string, number>, t: string) => m.get(t) ?? 0;
  return regular(nbaPast(s).games).map(g => { const x = g.homeGoals! - g.awayGoals!, row = [v(d, g.home), v(n, g.home), v(d, g.away), v(n, g.away), x > 0 ? 1 : 0, x]; d.set(g.home, v(d, g.home) + x); d.set(g.away, v(d, g.away) - x); n.set(g.home, v(n, g.home) + 1); n.set(g.away, v(n, g.away) + 1); return row; });
});
const loss = (rows: number[][], e: number, s: number, k: number) => rows.reduce((t, [a, m, b, n, y]) => { const p = 1 / (1 + Math.exp(-(s * (a / (m + k) - b / (n + k)) + e))); return t - Math.log(y ? p : 1 - p); }, 0) / rows.length;
const train = data.slice(0, 3).flat(); let best = [9, 0, 0, 0];
for (let e = 0; e <= 0.5; e += 0.02) for (let s = 0.04; s <= 0.24; s += 0.01) for (let k = 2; k <= 40; k += 2) { const l = loss(train, e, s, k); if (l < best[0]) best = [l, e, s, k]; }
const [, e, s, k] = best, params: Params = { homeEdge: +e.toFixed(2), scale: +s.toFixed(2), shrinkGames: k, gameSpread: +Math.sqrt(train.reduce((t, r) => t + (r[5] - (r[0] / (r[1] + k) - r[2] / (r[3] + k))) ** 2, 0) / train.length).toFixed(1), otRate: 0, soShare: 0 };
console.log(params, "log loss: fitted", best[0].toFixed(4), "held-out", loss(data[3], e, s, k).toFixed(4), "home edge only", loss(data[3], e, 0, 10).toFixed(4));
writeFileSync("src/engine/nba/params.ts", `import type { Params } from "../strength.ts";\n/** From scripts/fit-nba.ts: fitted on 2022-23 to 2024-25, checked on 2025-26. */\nexport const NBA_PARAMS: Params = ${JSON.stringify(params)};\n`);

for (const mode of ["strength", "coin"] as const) for (const what of ["playoffs", "atLeastPlayIn"] as const) {
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]); let brier = 0, n = 0;
  for (const season of NBA_PAST) {
    const rules = NBA_RULES[season], { games } = nbaPast(season), f = nbaFinish(rules, games), days = [...new Set(regular(games).map(g => g.date))], yes = new Set<string>();
    for (const c of Object.values(rules.conferences)) { const o = Object.values(c).flat().sort((a, b) => f.get(a)!.place - f.get(b)!.place), p = playInState(o.slice(6, 10), games); for (const t of what === "playoffs" ? [...o.slice(0, 6), p.seven!, p.eight!] : o.slice(0, 10)) yes.add(t); }
    // Play-in games aren't known to exist until the regular season ends.
    for (let i = 10; i < days.length - 1; i += 8) for (const [t, v] of simulateNba({ rules, games: asOf(regular(games), days[i]), mode, params, runs: 1500, seed: i })[what]) { const y = yes.has(t) ? 1 : 0, b = bins[Math.min(9, Math.floor(v * 10))]; b[0]++; b[1] += v; b[2] += y; brier += (v - y) ** 2; n++; }
  }
  console.log(mode, what, "Brier", (brier / n).toFixed(4), bins.map(([c, v, y]) => `${(100 * v / c).toFixed(0)}→${(100 * y / c).toFixed(0)}% (${c})`).join("  "));
}
