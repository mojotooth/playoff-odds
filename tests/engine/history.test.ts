import { describe, expect, test } from "vitest";
import { playoffStatus } from "../../src/engine/proof.ts";
import { records } from "../../src/engine/record.ts";
import { allTeams, finish, NHL_RULES } from "../../src/engine/rules/nhl.ts";
import { asOf, past, PAST } from "../past.ts";

describe.each(PAST)("%s", season => {
  const p = past(season), rules = NHL_RULES[season], teams = allTeams(rules), recs = records(teams, p.games), f = finish(rules, recs, p.games);
  const madeIt = new Set(p.final.filter(r => r.clinch && r.clinch !== "e").map(r => r.team));
  test("records match the league's", () => {
    for (const r of p.final) { const { team, confRank, clinch, ...rest } = r; expect([team, recs.get(team)]).toEqual([team, rest]); }
  });
  test("order and playoff teams match the league's", () => {
    for (const r of p.final) expect([r.team, f.get(r.team)!.confRank]).toEqual([r.team, r.confRank]);
    expect(teams.filter(t => f.get(t)!.in).sort()).toEqual([...madeIt].sort());
  });
  test("clinching is never wrong and never ahead of the league", () => {
    let late = 0, calls = 0;
    for (const [date, marks] of Object.entries(p.marks)) {
      const games = asOf(p.games, date);
      for (const t of teams) {
        const s = playoffStatus(rules, games, t), mark = marks[t];
        if (s === "clinched") expect([date, t, madeIt.has(t), !!mark && mark !== "e"]).toEqual([date, t, true, true]);
        if (s === "eliminated") { expect([date, t, madeIt.has(t)]).toEqual([date, t, false]); if (Object.values(p.marks[p.end]).includes("e")) expect([date, t, mark]).toEqual([date, t, "e"]); }
        if (mark) { calls++; if (s === "open") { late++; console.log(`${season} ${date} ${t}: league says ${mark}, we say open`); } }
      }
    }
    console.log(`${season}: ${late} of ${calls} team-days later than the league`);
  }, 60000);
});
