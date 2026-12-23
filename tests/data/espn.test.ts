import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseEspnDay } from "../../src/data/espn.ts";
import { allTeams, NHL_RULES } from "../../src/engine/rules/nhl.ts";
const teams = new Set(allTeams(NHL_RULES["2026-27"])), day = (d: string) => JSON.parse(readFileSync(new URL(`../fixtures/espn/${d}.json`, import.meta.url), "utf8"));
const find = (d: string, a: string, h: string) => parseEspnDay(day(d), teams).find(g => g.away === a && g.home === h)!;
test("regulation, overtime and shootout, with NHL team codes and eastern dates", () => {
  expect(find("20261222", "WPG", "NSH")).toMatchObject({ date: "2026-12-22" });
  expect(find("20261222", "WPG", "NSH").outcome).toMatch(/^[HA]S$/);
  expect(find("20261222", "MTL", "CBJ").outcome).toMatch(/^[HA]O$/);
  expect(find("20261222", "SJS", "SEA").outcome).toMatch(/^[HA]$/); // starts 02:40 the next day in UTC
  expect(find("20261222", "SJS", "SEA").date).toBe("2026-12-22");
  expect(find("20261219", "UTA", "EDM")).toMatchObject({ outcome: "HO", homeGoals: 3, awayGoals: 2 });
});
const tweak = (f: (e: any) => void) => { const j = day("20261222"); f(j.events[0]); return parseEspnDay({ events: [j.events[0]] }, teams); };
test("preseason and all-star games are left out, postponed ones wait", () => {
  expect(tweak(e => { e.season.type = 1; })).toEqual([]);
  expect(tweak(e => { e.status.type = { name: "STATUS_POSTPONED", completed: false, detail: "Postponed" }; })).toMatchObject([{ tbd: true }]);
  expect(tweak(e => { e.competitions[0].competitors[0].team.abbreviation = "ASG"; })).toEqual([]);
});
test("a game in progress has no result yet", () => expect(tweak(e => { e.status.type = { name: "STATUS_IN_PROGRESS", completed: false, detail: "2nd" }; })[0].outcome).toBeUndefined());
test("an unknown final label names the game", () => expect(() => tweak(e => { e.status.type.detail = "Final/2OT"; })).toThrow(/is final but reads "Final\/2OT"/));
