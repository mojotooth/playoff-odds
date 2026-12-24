import type { LeagueId } from "../engine/league.ts";
import type { TeamId } from "../engine/types.ts";
export interface Look { city: string; ground: string; text: "#fff" | "#000"; line: string; edge?: string }
const w = (city: string, c: string): Look => ({ city, ground: c, text: "#fff", line: c });
/** Bright colors carry black text, and their graph line gets a black edge so it shows on white ice. */
const b = (city: string, c: string): Look => ({ city, ground: c, text: "#000", line: c, edge: "#000" });
const NHL: Record<TeamId, Look> = {
  ANA: w("Anaheim", "#c8401a"), BOS: b("Boston", "#ffb81c"), BUF: w("Buffalo", "#003087"), CAR: w("Carolina", "#cc0000"), CBJ: w("Columbus", "#002654"),
  CGY: w("Calgary", "#c8102e"), CHI: w("Chicago", "#cf0a2c"), COL: w("Colorado", "#6f263d"), DAL: w("Dallas", "#00753e"), DET: w("Detroit", "#ce1126"),
  EDM: w("Edmonton", "#00205b"), FLA: w("Florida", "#b9112b"), LAK: w("Los Angeles", "#111111"), MIN: w("Minnesota", "#154734"), MTL: w("Montréal", "#af1e2d"),
  NJD: w("New Jersey", "#ce1126"), NSH: b("Nashville", "#ffb81c"), NYI: w("NY Islanders", "#00539b"), NYR: w("NY Rangers", "#0038a8"), OTT: w("Ottawa", "#c52032"),
  PHI: b("Philadelphia", "#f74902"), PIT: b("Pittsburgh", "#fcb514"), SEA: w("Seattle", "#0b3d52"), SJS: w("San Jose", "#006d75"), STL: w("St. Louis", "#002f87"),
  TBL: w("Tampa Bay", "#002868"), TOR: w("Toronto", "#00205b"), UTA: b("Utah", "#6cace4"), VAN: w("Vancouver", "#00205b"), VGK: b("Vegas", "#b4975a"),
  WPG: w("Winnipeg", "#041e42"), WSH: w("Washington", "#c8102e"),
};
const MLS: Record<TeamId, Look> = {
  ATL: w("Atlanta", "#80000a"), ATX: b("Austin", "#00b140"), CHI: w("Chicago", "#0a2a5e"), CIN: b("Cincinnati", "#fe5000"), CLB: b("Columbus", "#fedd00"), CLT: w("Charlotte", "#0f72b1"),
  COL: w("Colorado", "#862633"), DAL: w("Dallas", "#bf0d3e"), DC: w("D.C. United", "#111111"), HOU: b("Houston", "#ff6b00"), LA: w("LA Galaxy", "#00245d"), LAFC: b("LAFC", "#c39e6d"),
  MIA: b("Miami", "#f7b5cd"), MIN: b("Minnesota", "#8cd2f4"), MTL: w("Montréal", "#0033a1"), NE: w("New England", "#0a2240"), NSH: b("Nashville", "#ece83a"), NYC: b("NYCFC", "#6cace4"),
  ORL: w("Orlando", "#633492"), PHI: w("Philadelphia", "#071b2c"), POR: w("Portland", "#00482b"), RBNY: w("NY Red Bulls", "#ba0c2f"), RSL: w("Salt Lake", "#b30838"), SD: w("San Diego", "#1b3c6b"),
  SEA: b("Seattle", "#5d9741"), SJ: w("San Jose", "#0067b1"), SKC: b("Kansas City", "#91b0d5"), STL: w("St. Louis", "#c8123d"), TOR: w("Toronto", "#b81137"), VAN: w("Vancouver", "#00245e"),
};
export const LOOKS: Record<LeagueId, Record<TeamId, Look>> = { nhl: NHL, mls: MLS };
/** Team codes repeat between leagues (MIN, COL), and a page shows one league, so the page sets which looks are in use before drawing. */
export let TEAMS: Record<TeamId, Look> = NHL;
export const useLooks = (league: LeagueId): void => { TEAMS = LOOKS[league]; };
export const city = (t: TeamId): string => TEAMS[t]?.city ?? t;
