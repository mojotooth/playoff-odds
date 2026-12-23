import { expect, test } from "vitest";
import type { Game } from "../../src/engine/types.ts";
import { decodePicks, encodePicks, type Pick } from "../../src/site/picks.ts";
const games: Game[] = [{ id: "WSH-TOR-1", date: "2026-12-26", home: "TOR", away: "WSH" }, { id: "NYR-BOS-2", date: "2026-12-26", home: "BOS", away: "NYR" }, { id: "ANA-VGK-1", date: "2026-12-01", home: "VGK", away: "ANA", outcome: "H" }];
const picks: Pick[] = [{ gameId: "WSH-TOR-1", outcome: "HO" }, { gameId: "NYR-BOS-2", outcome: "A" }];
test("round trip", () => expect(decodePicks(encodePicks("ANA", picks), games)).toEqual({ team: "ANA", picks, replaced: [], ignored: 0 }));
test("a played game keeps its real result", () => expect(decodePicks("?team=ANA&picks=ANA-VGK-1_A.WSH-TOR-1_H", games)).toMatchObject({ picks: [{ gameId: "WSH-TOR-1", outcome: "H" }], replaced: ["ANA-VGK-1"] }));
test("nonsense is skipped", () => {
  expect(decodePicks("?team=__proto__&picks=..x_H.WSH-TOR-1_Q.WSH-TOR-1.WSH-TOR-1_A.WSH-TOR-1_H", games)).toEqual({ picks: [{ gameId: "WSH-TOR-1", outcome: "A" }], replaced: [], ignored: 4 });
  expect(decodePicks("?%E0%A4%A", games)).toEqual({ picks: [], replaced: [], ignored: 0 });
});
