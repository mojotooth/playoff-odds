import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { expect, test } from "vitest";
import { withIds } from "../../src/data/season.ts";
import { asOf } from "../../src/engine/record.ts";
import { addDays, build, lastFullDay } from "../../src/job/build.ts";
import type { OddsFile, StatusFile, TodayFile } from "../../src/job/files.ts";
import { LEAGUES } from "../../src/engine/league.ts";
import { save, updateAll } from "../../src/job/update.ts";
import { NHL_RULES } from "../../src/engine/rules/nhl.ts";
import { MLS_RULES } from "../../src/engine/mls/rules.ts";
import { mlsPast } from "../mls-past.ts";
import { nbaSample } from "../nba-sample.ts";
import { mlsSample } from "../mls-sample.ts";
import { sampleSeason } from "../sample.ts";
const S = "2026-27", all = withIds(sampleSeason(NHL_RULES[S], 6, 1)), R = { today: 300, past: 60 }, dir = () => mkdtempSync(`${tmpdir()}/odds-`);
const load = (d: string) => Object.fromEntries(["season", "odds", "today", "status"].map(n => [n, readFileSync(`${d}/${n}.json`, "utf8")]));
const ok = (games = all) => ({ ok: true as const, source: "espn" as const, games, notes: [] });
const day = addDays(all[0].date, 20), games = asOf(all, day);

test("first run fills every day from opening day; the next changes only the time", () => {
  const d = dir(); save(d, LEAGUES.nhl, S, ok(games), day, "t1", R);
  const a = load(d), odds = JSON.parse(a.odds) as OddsFile, today = JSON.parse(a.today) as TodayFile;
  expect(odds.days.map(x => x.date)).toEqual(Array.from({ length: 22 }, (_, i) => addDays(day, i - 21)));
  expect(today).toMatchObject({ through: day, next: addDays(day, 1) });
  expect(odds.days.at(-1)!.strength[0]).toBe(today.modes.strength[odds.teams[0]].playoffs);
  save(d, LEAGUES.nhl, S, ok(games), day, "t2", R);
  const b = load(d);
  expect([b.season, b.odds, b.today]).toEqual([a.season, a.odds, a.today]);
  expect(JSON.parse(b.status).updatedAt).toBe("t2");
});
test("a failed check leaves the data and its time alone", () => {
  const d = dir(); save(d, LEAGUES.nhl, S, ok(games), day, "t1", R); const a = load(d);
  expect(save(d, LEAGUES.nhl, S, { ok: false, problems: ["espn: no data"] }, day, "t2", R)).toBe(false);
  const b = load(d);
  expect([b.season, b.odds, b.today]).toEqual([a.season, a.odds, a.today]);
  expect(JSON.parse(b.status) as StatusFile).toMatchObject({ updatedAt: "t1", problem: ["espn: no data"] });
  save(d, LEAGUES.nhl, S, ok(games), day, "t3", R);
  expect(JSON.parse(load(d).status).problem).toBeUndefined();
});
test("a corrected score reworks that day and later, not earlier", () => {
  const d = dir(); save(d, LEAGUES.nhl, S, ok(games), day, "t1", R); const a = JSON.parse(load(d).odds) as OddsFile;
  const i = games.findIndex(g => g.date === addDays(all[0].date, 10)), fixed = games.map((g, k) => k === i ? { ...g, homeGoals: g.homeGoals! + 2, awayGoals: g.awayGoals! + 2 } : g);
  save(d, LEAGUES.nhl, S, ok(fixed), day, "t2", R); const b = JSON.parse(load(d).odds) as OddsFile;
  expect(b.days.map((x, k) => x.key === a.days[k].key)).toEqual(b.days.map(x => x.date < games[i].date));
});
test("a day with a game still going isn't counted yet", () => {
  const part = games.map(g => g.id === games.filter(x => x.date === day)[0].id ? { ...g, outcome: undefined } : g);
  expect(lastFullDay(part, day)).toBe(addDays(day, -1));
});
test("a finished season has no next game", () => {
  const d = dir(); save(d, LEAGUES.nhl, S, ok(all), "2027-08-01", "t", { today: 5, past: 2 });
  const o = JSON.parse(load(d).odds) as OddsFile, t = JSON.parse(load(d).today) as TodayFile;
  expect(t.next).toBeNull();
  expect(o.days.at(-1)!.date).toBe(all.at(-1)!.date);
  expect(o.days.at(-1)!.strength.every(x => x === 0 || x === 1)).toBe(true);
});

// --- from the independent review
const blank = asOf(all, "2026-01-01");
test("before opening night there is still a first day to show", () => {
  const d = dir(); save(d, LEAGUES.nhl, S, ok(blank), "2026-08-15", "t", R);
  const o = JSON.parse(load(d).odds) as OddsFile, t = JSON.parse(load(d).today) as TodayFile;
  expect(o.days.map(x => x.date)).toEqual([addDays(all[0].date, -1)]);
  expect(t.next).toBe(all[0].date);
});
test("the season changes in mid-September, and only once its rules exist", () => {
  expect(["2026-12-23", "2027-04-10", "2027-08-20", "2027-09-20", "2026-09-10", "2026-09-15"].map(d => LEAGUES.nhl.current(d))).toEqual(["2026-27", "2026-27", "2026-27", "2026-27", "2025-26", "2026-27"]);
});
test("results from a night still in progress wait for the rest of it", () => {
  const tonight = games.filter(g => g.date === day), part = games.map(g => g.id === tonight[0].id ? { ...g, outcome: undefined, homeGoals: undefined, awayGoals: undefined } : g), d = dir();
  save(d, LEAGUES.nhl, S, ok(part), day, "t", R);
  expect((JSON.parse(load(d).season).games as typeof games).filter(g => g.date === day && g.outcome)).toEqual([]);
});

test("one league's trouble never touches the other", async () => {
  const root = dir(), nba = withIds(nbaSample(2, 0)), mls = mlsSample(MLS_RULES["2027"], 3, 0), job = { root, today: "2027-02-10", now: "t1", runs: R };
  const good: NonNullable<Parameters<typeof updateAll>[0]["fetch"]> = async id => ({ ok: true, source: "espn", notes: [], games: id === "nhl" ? games : id === "nba" ? nba : withIds(mls) });
  expect(await updateAll({ ...job, fetch: good })).toEqual([]);
  const at = (l: string, f: string) => readFileSync(`${root}/${l}/${f}`, "utf8"), before = at("mls/2027", "odds.json");
  expect(await updateAll({ ...job, now: "t2", fetch: async (...a) => { if (a[0] === "mls") throw new Error("feed down"); return good(...a); } })).toEqual(["mls"]);
  expect(at("mls/2027", "odds.json")).toBe(before);
  expect(JSON.parse(at("mls/2027", "status.json"))).toEqual({ updatedAt: "t1", source: "espn", problem: ["feed down"] });
  expect(JSON.parse(at("nhl/2026-27", "status.json")).updatedAt).toBe("t2");
});
test("MLS season handover", () => expect(["2026-12-23", "2027-02-04", "2027-02-05", "2027-05-20"].map(d => LEAGUES.mls.current(d))).toEqual(["2026", "2026", "2027", "2027"]));

test("a season that's long over is left as it is, without asking for scores", async () => {
  const root = dir(), at = `${root}/mls/2026`, done = withIds(mlsPast("2026").games); save(at, LEAGUES.mls, "2026", ok(done), "2026-12-01", "t1", { today: 5, past: 2 }); const a = load(at);
  const fetch = async () => { throw new Error("asked"); };
  expect(await updateAll({ root, today: "2026-12-23", now: "t2", runs: R, only: "mls", fetch })).toEqual([]);
  expect(load(at)).toEqual(a); expect(JSON.parse(readFileSync(`${root}/mls/current.json`, "utf8"))).toEqual({ season: "2026" });
  expect(await updateAll({ root, today: addDays(done.at(-1)!.date, 5), now: "t2", runs: R, only: "mls", season: "2026", fetch })).toEqual(["mls"]); // late corrections still count
}, 60000);

test("the NBA's season file carries both numbers, day by day", () => {
  const out = build(LEAGUES.nba.open("2025-26"), withIds(nbaSample(3, 0.05)), null, "2025-10-26", { today: 200, past: 100 }), d = out.odds.days;
  for (const x of d) { expect(x.playIn!.strength).toHaveLength(30); x.playIn!.strength.forEach((p, i) => expect(p).toBeGreaterThanOrEqual(x.strength[i])); }
  expect(d.at(-1)!.playIn!.strength[0]).toBe(out.today.modes.strength[out.odds.teams[0]].playIn);
}, 60000);
test("NBA season handover", () => expect(["2026-12-25", "2027-09-30"].map(d => LEAGUES.nba.current(d))).toEqual(["2026-27", "2026-27"]));
