import type { TeamId } from "../engine/types.ts";
export interface Look { city: string; ground: string; text: "#fff" | "#000"; line: string; edge?: string }
const w = (city: string, c: string): Look => ({ city, ground: c, text: "#fff", line: c });
/** Bright colors carry black text, and their graph line gets a black edge so it shows on white ice. */
const b = (city: string, c: string): Look => ({ city, ground: c, text: "#000", line: c, edge: "#000" });
export const TEAMS: Record<TeamId, Look> = {
  ANA: w("Anaheim", "#c8401a"), BOS: b("Boston", "#ffb81c"), BUF: w("Buffalo", "#003087"), CAR: w("Carolina", "#cc0000"), CBJ: w("Columbus", "#002654"),
  CGY: w("Calgary", "#c8102e"), CHI: w("Chicago", "#cf0a2c"), COL: w("Colorado", "#6f263d"), DAL: w("Dallas", "#00753e"), DET: w("Detroit", "#ce1126"),
  EDM: w("Edmonton", "#00205b"), FLA: w("Florida", "#b9112b"), LAK: w("Los Angeles", "#111111"), MIN: w("Minnesota", "#154734"), MTL: w("Montréal", "#af1e2d"),
  NJD: w("New Jersey", "#ce1126"), NSH: b("Nashville", "#ffb81c"), NYI: w("NY Islanders", "#00539b"), NYR: w("NY Rangers", "#0038a8"), OTT: w("Ottawa", "#c52032"),
  PHI: b("Philadelphia", "#f74902"), PIT: b("Pittsburgh", "#fcb514"), SEA: w("Seattle", "#0b3d52"), SJS: w("San Jose", "#006d75"), STL: w("St. Louis", "#002f87"),
  TBL: w("Tampa Bay", "#002868"), TOR: w("Toronto", "#00205b"), UTA: b("Utah", "#6cace4"), VAN: w("Vancouver", "#00205b"), VGK: b("Vegas", "#b4975a"),
  WPG: w("Winnipeg", "#041e42"), WSH: w("Washington", "#c8102e"),
};
export const city = (t: TeamId): string => TEAMS[t]?.city ?? t;
