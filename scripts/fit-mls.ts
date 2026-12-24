// Chooses the MLS score model's numbers from 2023 to 2025, then checks them on 2026.
import { writeFileSync } from "node:fs";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "../src/engine/mls/rules.ts";
import { simulateMls, type MlsParams } from "../src/engine/mls/simulate.ts";
import { asOf } from "../src/engine/record.ts";
import { mlsPast, MLS_PAST } from "../tests/mls-past.ts";
const seasons = MLS_PAST.map(mlsPast), rows = seasons.map(p => {
  const s = new Map<string, number[]>(), out: number[][] = [], at = (t: string) => s.get(t) ?? s.set(t, [0, 0, 0]).get(t)!;
  for (const g of p.games) { const h = at(g.home), a = at(g.away); out.push([...h, ...a, g.homeGoals!, g.awayGoals!]); h[0]++; h[1] += g.homeGoals!; h[2] += g.awayGoals!; a[0]++; a[1] += g.awayGoals!; a[2] += g.homeGoals!; }
  return out;
});
const train = rows.slice(0, 3).flat(), mean = (f: (r: number[]) => number) => train.reduce((s, r) => s + f(r), 0) / train.length, homeGoals = mean(r => r[6]), awayGoals = mean(r => r[7]), avg = (homeGoals + awayGoals) / 2;
const loss = (R: number[][], ka: number, kd: number) => { let s = 0; for (const [n, f, c, m, e, d, x, y] of R) { const a = (g: number, k: number, q: number) => (g / avg + k) / (q + k), lh = homeGoals * a(f, ka, n) * a(d, kd, m), la = awayGoals * a(e, ka, m) * a(c, kd, n); s += lh - x * Math.log(lh) + la - y * Math.log(la); } return s / R.length; };
let best = [9, 0, 0]; for (let ka = 4; ka <= 120; ka += 4) for (let kd = 4; kd <= 160; kd += 4) { const l = loss(train, ka, kd); if (l < best[0]) best = [l, ka, kd]; }
const params: MlsParams = { homeGoals: +homeGoals.toFixed(3), awayGoals: +awayGoals.toFixed(3), attackShrink: best[1], defenceShrink: best[2], drawLift: 0 };
// Draws a plain score model gives, against how many there really are.
const pois = (l: number, k: number) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
let level = 0, one = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const p = pois(homeGoals, i) * pois(awayGoals, j); if (i === j) level += p; if (Math.abs(i - j) === 1) one += p; }
params.drawLift = +Math.max(0, (mean(r => r[6] === r[7] ? 1 : 0) - level) / one).toFixed(3);
console.log(params, "loss", best[0].toFixed(4), "2026:", loss(rows[3], best[1], best[2]).toFixed(4), "2026 with no team ratings:", loss(rows[3], 1e6, 1e6).toFixed(4), "plain draws", level.toFixed(3));
writeFileSync("src/engine/mls/params.ts", `import type { MlsParams } from "./simulate.ts";\n/** From scripts/fit-mls.ts: fitted on 2023 to 2025, checked on 2026. */\nexport const MLS_PARAMS: MlsParams = ${JSON.stringify(params)};\n`);
for (const mode of ["strength", "coin"] as const) for (const set of [[0, 1, 2, 3], [3]]) {
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]); let brier = 0, n = 0;
  for (const i of set) { const p = seasons[i], rules = MLS_RULES[p.season], f = mlsFinish(rules, mlsRecords(rules, p.games)), days = [...new Set(p.games.map(g => g.date))];
    for (let d = 3; d < days.length - 1; d += 5) for (const [t, v] of simulateMls({ rules, games: asOf(p.games, days[d]), mode, params, runs: 2000, seed: d }).playoffs) { const y = f.get(t)!.in ? 1 : 0, b = bins[Math.min(9, Math.floor(v * 10))]; b[0]++; b[1] += v; b[2] += y; brier += (v - y) ** 2; n++; } }
  console.log(mode, set.length > 1 ? "all four" : "2026 only", "Brier", (brier / n).toFixed(4), bins.map(([c, v, y]) => c ? `${(100 * v / c).toFixed(0)}→${(100 * y / c).toFixed(0)} (${c})` : "-").join("  "));
}
