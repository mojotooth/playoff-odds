import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { expect, test } from "vitest";
import { withIds } from "../../src/data/season.ts";
import { asOf } from "../../src/engine/record.ts";
import { addDays, lastFullDay } from "../../src/job/build.ts";
import type { OddsFile, StatusFile, TodayFile } from "../../src/job/files.ts";
import { currentSeason, save } from "../../src/job/update.ts";
import { NHL_RULES } from "../../src/engine/rules/nhl.ts";
import { sampleSeason } from "../sample.ts";
const S = "2026-27", all = withIds(sampleSeason(NHL_RULES[S], 6, 1)), R = { today: 300, past: 60 }, dir = () => mkdtempSync(`${tmpdir()}/odds-`);
const load = (d: string) => Object.fromEntries(["season", "odds", "today", "status"].map(n => [n, readFileSync(`${d}/${n}.json`, "utf8")]));
const ok = (games = all) => ({ ok: true as const, source: "espn" as const, games, notes: [] });
const day = addDays(all[0].date, 20), games = asOf(all, day);

test("first run fills every day from opening day; the next changes only the time", () => {
  const d = dir(); save(d, S, ok(games), day, "t1", R);
  const a = load(d), odds = JSON.parse(a.odds) as OddsFile, today = JSON.parse(a.today) as TodayFile;
  expect(odds.days.map(x => x.date)).toEqual(Array.from({ length: 22 }, (_, i) => addDays(day, i - 21)));
  expect(today).toMatchObject({ through: day, next: addDays(day, 1) });
  expect(odds.days.at(-1)!.strength[0]).toBe(today.modes.strength[odds.teams[0]].playoffs);
  save(d, S, ok(games), day, "t2", R);
  const b = load(d);
  expect([b.season, b.odds, b.today]).toEqual([a.season, a.odds, a.today]);
  expect(JSON.parse(b.status).updatedAt).toBe("t2");
});
test("a failed check leaves the data and its time alone", () => {
  const d = dir(); save(d, S, ok(games), day, "t1", R); const a = load(d);
  expect(save(d, S, { ok: false, problems: ["espn: no data"] }, day, "t2", R)).toBe(false);
  const b = load(d);
  expect([b.season, b.odds, b.today]).toEqual([a.season, a.odds, a.today]);
  expect(JSON.parse(b.status) as StatusFile).toMatchObject({ updatedAt: "t1", problem: ["espn: no data"] });
  save(d, S, ok(games), day, "t3", R);
  expect(JSON.parse(load(d).status).problem).toBeUndefined();
});
test("a corrected score reworks that day and later, not earlier", () => {
  const d = dir(); save(d, S, ok(games), day, "t1", R); const a = JSON.parse(load(d).odds) as OddsFile;
  const i = games.findIndex(g => g.date === addDays(all[0].date, 10)), fixed = games.map((g, k) => k === i ? { ...g, homeGoals: g.homeGoals! + 2, awayGoals: g.awayGoals! + 2 } : g);
  save(d, S, ok(fixed), day, "t2", R); const b = JSON.parse(load(d).odds) as OddsFile;
  expect(b.days.map((x, k) => x.key === a.days[k].key)).toEqual(b.days.map(x => x.date < games[i].date));
});
test("a day with a game still going isn't counted yet", () => {
  const part = games.map(g => g.id === games.filter(x => x.date === day)[0].id ? { ...g, outcome: undefined } : g);
  expect(lastFullDay(part, day)).toBe(addDays(day, -1));
});
test("a finished season has no next game", () => {
  const d = dir(); save(d, S, ok(all), "2027-08-01", "t", { today: 5, past: 2 });
  const o = JSON.parse(load(d).odds) as OddsFile, t = JSON.parse(load(d).today) as TodayFile;
  expect(t.next).toBeNull();
  expect(o.days.at(-1)!.date).toBe(all.at(-1)!.date);
  expect(o.days.at(-1)!.strength.every(x => x === 0 || x === 1)).toBe(true);
});

// --- from the independent review
const blank = asOf(all, "2026-01-01");
test("before opening night there is still a first day to show", () => {
  const d = dir(); save(d, S, ok(blank), "2026-08-15", "t", R);
  const o = JSON.parse(load(d).odds) as OddsFile, t = JSON.parse(load(d).today) as TodayFile;
  expect(o.days.map(x => x.date)).toEqual([addDays(all[0].date, -1)]);
  expect(t.next).toBe(all[0].date);
});
test("the season changes in mid-September, and only once its rules exist", () => {
  expect(["2026-12-23", "2027-04-10", "2027-08-20", "2027-09-20", "2026-09-10", "2026-09-15"].map(currentSeason)).toEqual(["2026-27", "2026-27", "2026-27", "2026-27", "2025-26", "2026-27"]);
});
test("results from a night still in progress wait for the rest of it", () => {
  const tonight = games.filter(g => g.date === day), part = games.map(g => g.id === tonight[0].id ? { ...g, outcome: undefined, homeGoals: undefined, awayGoals: undefined } : g), d = dir();
  save(d, S, ok(part), day, "t", R);
  expect((JSON.parse(load(d).season).games as typeof games).filter(g => g.date === day && g.outcome)).toEqual([]);
});
