// Chooses the strength model's numbers from three past seasons, then checks them on a fourth.
import { writeFileSync } from "node:fs";
import { records } from "../src/engine/record.ts";
import { allTeams, finish, NHL_RULES } from "../src/engine/rules/nhl.ts";
import { simulate } from "../src/engine/simulate.ts";
import type { Params } from "../src/engine/strength.ts";
import { asOf, past, PAST } from "../tests/past.ts";

const data = PAST.map(s => {
  const p = past(s), teams = allTeams(NHL_RULES[s]), gd = new Map(teams.map(t => [t, 0])), gp = new Map(teams.map(t => [t, 0])), rows: number[][] = [];
  for (const g of p.games) {
    rows.push([gd.get(g.home)!, gp.get(g.home)!, gd.get(g.away)!, gp.get(g.away)!, g.outcome![0] === "H" ? 1 : 0]);
    const d = g.homeGoals! - g.awayGoals!;
    gd.set(g.home, gd.get(g.home)! + d); gd.set(g.away, gd.get(g.away)! - d); gp.set(g.home, gp.get(g.home)! + 1); gp.set(g.away, gp.get(g.away)! + 1);
  }
  return rows;
});
const loss = (rows: number[][], e: number, s: number, k: number) => rows.reduce((t, [a, m, b, n, y]) => { const p = 1 / (1 + Math.exp(-(s * (a / (m + k) - b / (n + k)) + e))); return t - Math.log(y ? p : 1 - p); }, 0) / rows.length;
const train = data.slice(0, 3).flat(); let best = [9, 0, 0, 0];
for (let e = 0; e <= 0.4; e += 0.02) for (let s = 0.1; s <= 1.2; s += 0.05) for (let k = 5; k <= 80; k += 5) { const l = loss(train, e, s, k); if (l < best[0]) best = [l, e, s, k]; }
const [, homeEdge, scale, shrinkGames] = best, all = PAST.slice(0, 3).flatMap(s => past(s).games), ot = all.filter(g => g.outcome!.length > 1);
const params: Params = { homeEdge: +homeEdge.toFixed(2), scale: +scale.toFixed(2), shrinkGames, gameSpread: +Math.sqrt(all.reduce((t, g) => t + (g.homeGoals! - g.awayGoals!) ** 2, 0) / all.length).toFixed(2), otRate: +(ot.length / all.length).toFixed(3), soShare: +(ot.filter(g => g.outcome![1] === "S").length / ot.length).toFixed(3) };
console.log(params, "log loss: fitted", best[0].toFixed(4), "held-out", loss(data[3], homeEdge, scale, shrinkGames).toFixed(4), "home edge only", loss(data[3], homeEdge, 0, 10).toFixed(4));
writeFileSync("src/engine/params.ts", `import type { Params } from "./strength.ts";\n/** From scripts/fit.ts: fitted on 2022-23 to 2024-25, checked on 2025-26. */\nexport const NHL_PARAMS: Params = ${JSON.stringify(params)};\n`);

for (const mode of ["strength", "coin"] as const) {
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]); let brier = 0, n = 0;
  for (const s of PAST) {
    const p = past(s), rules = NHL_RULES[s], f = finish(rules, records(allTeams(rules), p.games), p.games), days = [...new Set(p.games.map(g => g.date))];
    for (let i = 10; i < days.length - 1; i += 8) for (const [t, v] of simulate({ rules, games: asOf(p.games, days[i]), mode, params, runs: 1500, seed: i }).playoffs) {
      const y = f.get(t)!.in ? 1 : 0, b = bins[Math.min(9, Math.floor(v * 10))]; b[0]++; b[1] += v; b[2] += y; brier += (v - y) ** 2; n++;
    }
  }
  console.log(mode, "Brier", (brier / n).toFixed(4)); for (const [c, v, y] of bins) console.log(`  said ${(100 * v / c).toFixed(0).padStart(3)}%  happened ${(100 * y / c).toFixed(0).padStart(3)}%  (${c})`);
}
