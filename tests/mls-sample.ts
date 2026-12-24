import { rng } from "../src/engine/rng.ts";
import type { MlsRules } from "../src/engine/mls/rules.ts";
import type { Game, Outcome } from "../src/engine/types.ts";
export const scored = (o: Outcome, r: () => number): Pick<Game, "outcome" | "homeGoals" | "awayGoals"> => { const lo = Math.floor(r() * 3), hi = o === "D" ? lo : lo + 1 + Math.floor(r() * 3); return { outcome: o, homeGoals: o === "A" ? lo : hi, awayGoals: o === "A" ? hi : lo }; };
/** Each conference opponent once, `played` share decided at random. */
export function mlsSample(rules: MlsRules, seed: number, played: number): Game[] {
  const r = rng(seed), rounds: [string, string][][] = [];
  for (const c of Object.values(rules.conferences)) {
    const t: (string | null)[] = [...c]; if (t.length % 2) t.push(null);
    for (let k = 0; k < t.length - 1; k++) { const day: [string, string][] = []; for (let i = 0; i < t.length / 2; i++) { const a = t[i], b = t[t.length - 1 - i]; if (a && b) { const [ia, ib] = [c.indexOf(a), c.indexOf(b)], n = c.length; day.push((ib - ia + n) % n <= n / 2 ? [a, b] : [b, a]); } } (rounds[k] ??= []).push(...day); t.splice(1, 0, t.pop()!); }
  }
  const all = rounds.flatMap((d, i) => d.map(([home, away]) => ({ id: `${away}-${home}-1`, date: new Date(Date.UTC(2027, 1, 20) + i * 7 * 864e5).toISOString().slice(0, 10), home, away }) as Game));
  return all.map((g, i) => i < played * all.length ? { ...g, ...scored((["H", "H", "D", "A"] as Outcome[])[Math.floor(r() * 4)], r) } : g);
}
/** Eight teams with repeats, `left` games open. */
export function mlsSmall(seed: number, left: number, shape: { places: number; two?: boolean }, tonight = left): { rules: MlsRules; games: Game[] } {
  const r = rng(seed), T = [..."ABCDEFGH"], rules: MlsRules = { season: "x", places: shape.places, hosts: 1, conferences: shape.two ? { N: T.slice(0, 4), S: T.slice(4) } : { N: T } };
  const shuffle = <X,>(l: X[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const pairs = shuffle(Array.from({ length: 6 }, () => { const l = shuffle([...T]); return [0, 2, 4, 6].map(i => [l[i], l[i + 1]]); }).flat());
  return { rules, games: pairs.map(([home, away], i): Game => ({ id: `g${i}`, home, away, date: i < 24 - left ? "2027-04-01" : i < 24 - left + tonight ? "2027-04-02" : "2027-04-03", ...(i < 24 - left ? scored((["H", "D", "A"] as Outcome[])[Math.floor(r() * 3)], r) : {}) })) };
}
/** Every way to finish, with modest and lopsided scores. */
export function mlsEnds(games: Game[], see: (done: Game[], outcomes: string) => void): void {
  const open = games.flatMap((g, i) => g.outcome ? [] : [i]), S: [number, number][] = [[1, 0], [60, 0], [1, 1], [50, 50], [0, 1], [0, 60]];
  for (let c = 0; c < 6 ** open.length; c++) { const done = [...games]; let q = c, key = ""; for (const i of open) { const [h, a] = S[q % 6]; q = Math.floor(q / 6); const outcome: Outcome = h > a ? "H" : h < a ? "A" : "D"; key += outcome; done[i] = { ...games[i], outcome, homeGoals: h, awayGoals: a }; } see(done, key); }
}
