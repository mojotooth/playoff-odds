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
/** Each club's official colors from trucolor.net's MLS page, December 2026: the one fans know it by. */
const MLS: Record<TeamId, Look> = {
  ATL: w("Atlanta", "#9d2235"), ATX: b("Austin", "#00b140"), CHI: w("Chicago", "#d50032"), CIN: b("Cincinnati", "#fe5000"), CLB: b("Columbus", "#fedd00"), CLT: b("Charlotte", "#0085ca"),
  COL: w("Colorado", "#862633"), DAL: w("Dallas", "#bf0d3e"), DC: w("D.C. United", "#010101"), HOU: b("Houston", "#ff6900"), LA: w("LA Galaxy", "#00205b"), LAFC: b("LAFC", "#c6aa76"),
  MIA: b("Miami", "#f5b6cd"), MIN: b("Minnesota", "#8dc8e8"), MTL: w("Montréal", "#003da5"), NE: w("New England", "#0c2340"), NSH: b("Nashville", "#ede939"), NYC: b("NYCFC", "#9fd2ff"),
  ORL: w("Orlando", "#5f249f"), PHI: w("Philadelphia", "#051c2c"), POR: w("Portland", "#2c5234"), RBNY: w("NY Red Bulls", "#ba0c2f"), RSL: w("Salt Lake", "#9d2235"), SD: w("San Diego", "#252a36"),
  SEA: b("Seattle", "#2cc84d"), SJ: w("San Jose", "#003da5"), SKC: b("Kansas City", "#a7bcd6"), STL: w("St. Louis", "#e0004d"), TOR: w("Toronto", "#a6192e"), VAN: w("Vancouver", "#13294b"),
};
export const LOOKS: Record<LeagueId, Record<TeamId, Look>> = { nhl: NHL, mls: MLS };
/** Team codes repeat between leagues (MIN, COL), and a page shows one league, so the page sets which looks are in use before drawing. */
export let TEAMS: Record<TeamId, Look> = NHL;
export const useLooks = (league: LeagueId): void => { TEAMS = LOOKS[league]; };
export const city = (t: TeamId): string => TEAMS[t]?.city ?? t;
