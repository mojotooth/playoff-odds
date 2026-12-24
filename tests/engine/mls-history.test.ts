import { describe, expect, test } from "vitest";
import { mlsStatus } from "../../src/engine/mls/proof.ts";
import { mlsFinish, mlsRecords, mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import { asOf } from "../../src/engine/record.ts";
import { mlsPast, MLS_PAST } from "../mls-past.ts";
describe.each(MLS_PAST)("MLS %s", season => {
  const p = mlsPast(season), rules = MLS_RULES[season], recs = mlsRecords(rules, p.games), f = mlsFinish(rules, recs), table = Object.values(p.final).flat();
  test("records, order and qualifiers match the published table", () => {
    expect(table.length).toBe(mlsTeams(rules).length);
    for (const r of table) {
      expect([r.team, recs.get(r.team)]).toMatchObject([r.team, { gp: r.gamesPlayed, pts: r.points, w: r.wins, d: r.ties, l: r.losses, gf: r.pointsFor, ga: r.pointsAgainst }]);
      expect([r.team, f.get(r.team)!.seed, f.get(r.team)!.undecided, f.get(r.team)!.in]).toEqual([r.team, r.rank, false, /^Qualifies/.test(r.note ?? "")]);
    }
  });
  test("clinching is never contradicted by how it ended", () => {
    const days = [...new Set(p.games.map(g => g.date))].slice(-14); let first = "", said = 0;
    for (const d of days) { const games = asOf(p.games, d); for (const t of mlsTeams(rules)) for (const goal of ["playoffs", "host", "first", "shield"] as const) {
      const s = mlsStatus(rules, games, t, goal), x = f.get(t)!, won = goal === "playoffs" ? x.in : goal === "host" ? x.seed <= 4 : goal === "first" ? x.seed === 1 : x.shield === 1;
      if (s !== "open") { said++; if (goal === "playoffs" && s === "clinched") first ||= `${d} ${t}`; expect([d, t, goal, s]).toEqual([d, t, goal, won ? "clinched" : "eliminated"]); }
    } }
    console.log(`MLS ${season}: ${said} calls in the last ${days.length} game days, first clinch by ${first}`);
  }, 60000);
});
