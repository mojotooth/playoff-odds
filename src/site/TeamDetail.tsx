import type { Status } from "../engine/proof.ts";
import type { LeagueId } from "../engine/league.ts";
import type { TeamToday } from "../job/files.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds, shortDate } from "./format.ts";
import { Range } from "./RootFor.tsx";

const HOCKEY = [["D1", "Wins division"], ["D2", "Second in division"], ["D3", "Third in division"], ["WC1", "First wild card"], ["WC2", "Second wild card"], ["OUT", "Misses"]] as const;
const ORDER = ["Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
const soccer = (places: number): [string, string][] => [["S1", "First in the conference"], ["HOST", "Top four, hosts round one"], ...Array.from({ length: places - 1 }, (_, i): [string, string] => [`S${i + 2}`, ORDER[i] ?? `Seed ${i + 2}`]), ["OUT", "Misses"]];
const HOOPS = [["DIRECT", "Top six, straight in"], ["P1", "First in the conference"], ["P2", "Second"], ["P3", "Third"], ["P4", "Fourth"], ["P5", "Fifth"], ["P6", "Sixth"], ["PI", "Lands in the play-in"], ["VIA", "Gets in through the play-in"], ["OUT", "Misses the playoffs"]] as const;
const MIN_RUNS = 200;

export function Spots({ now, status, league, places, played, locked }: { now: TeamToday; status: Status; /** The regular season is over, so certain means certain. */ played?: boolean; /** Sure of the play-in and nothing better. */ locked?: boolean; league: LeagueId; places: number }) {
  const list: readonly (readonly [string, string])[] = league === "mls" ? soccer(places) : league === "nba" ? HOOPS : HOCKEY;
  /** NBA: top six, the play-in or neither may each be settled on its own. */
  const hoops = (k: string): Status => {
    if (played && now.spots[k] % 1 === 0) return now.spots[k] ? "clinched" : "eliminated";
    if (status === "eliminated" && !played) return k === "OUT" ? "clinched" : "eliminated";
    if (status === "clinched" && !played) return k === "DIRECT" ? "clinched" : k[0] === "P" && k !== "PI" ? "open" : "eliminated";
    return locked ? (k === "PI" ? "clinched" : k === "VIA" || k === "OUT" ? "open" : "eliminated") : "open";
  };
  const proven = (k: string): Status => league === "nba" ? hoops(k) : status === "open" ? "open" : (k === "OUT") === (status === "eliminated") ? (k === "OUT" ? "clinched" : "open") : "eliminated";
  return <div>{list.map(([k, name]) => <div class="row" key={k}><span>{name}</span><i style={{ "--p": `${now.spots[k] * 100}%` }} /><b>{odds(now.spots[k], proven(k))}</b></div>)}
    <div class="row"><span>{league === "mls" ? "Supporters' Shield" : "Best record in the league"}</span><i style={{ "--p": `${now.best * 100}%` }} /><b>{odds(now.best)}</b></div></div>;
}

/** "Finish with X points, get in Y% of the time", trimmed to the totals where the answer changes. */
export function Points({ now, unit }: { now: TeamToday; unit: "points" | "wins" }) {
  const rows = now.points.filter(r => r[1] >= MIN_RUNS), share = (r: typeof rows[0]) => r[2] / r[1];
  const lo = rows.findLastIndex(r => share(r) < 0.01), hi = rows.findIndex(r => share(r) > 0.99), shown = rows.slice(Math.max(0, lo), hi < 0 ? undefined : hi + 1);
  if (shown.length < 2) return <p class="sub">Every likely total leads to the same answer.</p>;
  return <div class="pts" role="table" aria-label="Chance of the playoffs by final points">{[...shown].reverse().map(r => <div class="row" role="row" key={r[0]}><span role="cell">{r[0]} {unit}</span><i style={{ "--p": `${share(r) * 100}%` }} /><b role="cell">{odds(share(r))}</b></div>)}</div>;
}

export function BigGames({ team, now, games, waiting }: { /** Still in the play-in, with no opponent yet. */ waiting?: boolean; team: TeamId; now: TeamToday; games: Map<string, Game> }) {
  const top = [...now.own].sort((a, b) => b[1] - b[2] - a[1] + a[2]).slice(0, 6);
  if (!top.length) return <p class="sub">{waiting ? "The next play-in game isn't set yet." : "No games left."}</p>;
  return <div>{top.map(([id, win, lose, draw]) => { const g = games.get(id)!, home = g.home === team;
    return <div class="g" key={id}><p><strong>{home ? `${city(g.away)} at home` : `at ${city(g.home)}`}</strong><em>{g.tbd ? "Date not set" : shortDate(g.date)}</em></p><Range lo={lose} hi={win} now={now.playoffs} /><small><span>{odds(lose)} with a loss</span>{draw !== undefined && <span>{odds(draw)} with a draw</span>}<span>{odds(win)} with a win</span></small></div>; })}</div>;
}
