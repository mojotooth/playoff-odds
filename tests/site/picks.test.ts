import { expect, test } from "vitest";
import type { Game } from "../../src/engine/types.ts";
import { decodePicks, encodePicks, type Pick } from "../../src/site/picks.ts";
const games: Game[] = [{ id: "WSH-TOR-1", date: "2026-12-26", home: "TOR", away: "WSH" }, { id: "NYR-BOS-2", date: "2026-12-26", home: "BOS", away: "NYR" }, { id: "ANA-VGK-1", date: "2026-12-01", home: "VGK", away: "ANA", outcome: "H" }];
const N = { league: "nhl" as const, season: "2026-27" }, M = { league: "mls" as const, season: "2027" };
const picks: Pick[] = [{ gameId: "WSH-TOR-1", outcome: "HO" }, { gameId: "NYR-BOS-2", outcome: "A" }];
test("round trip", () => expect(decodePicks(encodePicks("ANA", picks, "coin", N), games, N)).toEqual({ team: "ANA", mode: "coin", picks, replaced: [], ignored: 0 }));
test("a played game keeps its real result", () => expect(decodePicks("?team=ANA&picks=ANA-VGK-1_A.WSH-TOR-1_H", games, N)).toMatchObject({ picks: [{ gameId: "WSH-TOR-1", outcome: "H" }], replaced: ["ANA-VGK-1"] }));
test("nonsense is skipped", () => {
  expect(decodePicks("?team=__proto__&picks=..x_H.WSH-TOR-1_Q.WSH-TOR-1.WSH-TOR-1_A.WSH-TOR-1_H", games, N)).toEqual({ picks: [{ gameId: "WSH-TOR-1", outcome: "A" }], replaced: [], ignored: 4 });
  expect(decodePicks("?%E0%A4%A", games, N)).toEqual({ picks: [], replaced: [], ignored: 0 });
});
test("a link from another season doesn't pick this season's games", () => expect(decodePicks(encodePicks("ANA", picks, "strength", { ...N, season: "2025-26" }), games, N)).toEqual({ team: "ANA", picks: [], replaced: [], ignored: 2 }));
test("draws travel in MLS links and mean nothing in NHL ones", () => {
  const mls: Game[] = [{ id: "SJ-POR-1", date: "2027-02-20", home: "POR", away: "SJ" }], p: Pick[] = [{ gameId: "SJ-POR-1", outcome: "D" }], q = encodePicks("POR", p, "strength", M);
  expect(q).toBe("?league=mls&team=POR&season=2027&picks=SJ-POR-1_D");
  expect(decodePicks(q, mls, M)).toEqual({ team: "POR", picks: p, replaced: [], ignored: 0 });
  expect(decodePicks("?team=TOR&picks=WSH-TOR-1_D", games, N)).toMatchObject({ picks: [], ignored: 1 });
  expect(decodePicks("?league=mls&team=ANA", mls, M).team).toBeUndefined();
});
