import { expect, test } from "vitest";
import { LOOKS } from "../../src/site/colors.ts";
import { odds } from "../../src/site/format.ts";
import { mlsTeams, MLS_RULES } from "../../src/engine/mls/rules.ts";
import { nbaTeams, NBA_RULES } from "../../src/engine/nba/rules.ts";
import { allTeams, NHL_RULES } from "../../src/engine/rules/nhl.ts";
const lum = (c: string) => { const h = c.length === 4 ? [...c.slice(1)].map(x => x + x) : c.slice(1).match(/../g)!; const [r, g, b] = h.map(x => { const v = parseInt(x, 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test("every team is readable", () => {
  expect(Object.keys(LOOKS.mls).sort()).toEqual(mlsTeams(MLS_RULES["2027"]).sort());
  expect(Object.keys(LOOKS.nhl).sort()).toEqual(allTeams(NHL_RULES["2026-27"]).sort());
  expect(Object.keys(LOOKS.nba).sort()).toEqual(nbaTeams(NBA_RULES["2026-27"]).sort());
  for (const [t, c] of [...Object.entries(LOOKS.nhl), ...Object.entries(LOOKS.mls), ...Object.entries(LOOKS.nba)]) { expect([t, contrast(c.ground, c.text) >= 4.5]).toEqual([t, true]); expect([t, contrast(c.edge ?? c.line, "#fff") >= 3]).toEqual([t, true]); }
});
test("only proof earns 100% or 0%", () => {
  expect([1, 0.99996, 0.9994, 0.41, 0.004, 0.0001, 0].map(p => odds(p))).toEqual([">99.9%", ">99.9%", "99.9%", "41%", "0.4%", "<0.1%", "<0.1%"]);
  expect([odds(0.99, "clinched"), odds(0.01, "eliminated")]).toEqual(["100%", "0%"]);
});
test("no two teams in a league share a name", () => { for (const l of Object.values(LOOKS)) { const n = Object.values(l).map(x => x.city); expect(new Set(n).size).toBe(n.length); } });
