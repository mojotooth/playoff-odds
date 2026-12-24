import type { Scenarios } from "../engine/scenarios.ts";
import type { TeamToday } from "../job/files.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds } from "./format.ts";

export function Range({ lo, hi, now }: { lo: number; hi: number; now: number }) {
  return <div class="sw" aria-hidden="true"><i style={{ left: `${lo * 100}%`, width: `${Math.max(1, (hi - lo) * 100)}%` }} /><u style={{ left: `${now * 100}%` }} /></div>;
}
const swing = (a: number, b: number) => `${((a - b) * 100).toFixed(1)} point swing`;

export function RootFor({ team, now, games, night }: { team: TeamId; now: TeamToday; games: Map<string, Game>; night?: Scenarios }) {
  if (!now.swings.length) return <p class="sub">No game that day moves {city(team)}'s odds enough to matter.</p>;
  return <div>{now.swings.slice(0, 8).map(s => {
    const g = games.get(s.gameId)!;
    if (s.three) {
      const names = [`${city(g.home)} win`, "Draw", `${city(g.away)} win`], best = s.three.indexOf(Math.max(...s.three)), sure = night?.clinch.some(c => c.length === 1 && c[0].gameId === s.gameId && (c[0].needs === "unbeaten" ? best === 1 || c[0].team === s.root : c[0].needs === "drawn" ? best === 1 : c[0].team === s.root));
      return <div class="g" key={s.gameId}><p><strong>{s.root === "draw" ? `${city(g.home)} and ${city(g.away)} to draw` : `${city(s.root)} over ${city(s.root === g.home ? g.away : g.home)}`}</strong><em>{sure ? "Clinches" : odds(s.ifWin)}</em></p>
        <Range lo={s.ifLose} hi={s.ifWin} now={now.playoffs} />
        <div class="three">{names.map((n, i) => <span key={n} class={i === best ? "best" : ""}>{n}<b>{odds(s.three![i])}</b></span>)}</div></div>;
    }
    const other = g.home === s.root ? g.away : g.home;
    return <div class="g" key={s.gameId}><p><strong>{city(s.root as TeamId)} over {city(other)}</strong><em>{night?.clinch.some(c => c.length === 1 && c[0].gameId === s.gameId && c[0].team === s.root && c[0].needs !== "regWin") ? "Clinches" : odds(s.ifWin)}</em></p>
      <Range lo={s.ifLose} hi={s.ifWin} now={now.playoffs} />
      <small><span>{odds(s.ifLose)} if {city(other)} wins</span><span>{swing(s.ifWin, s.ifLose)}</span></small></div>;
  })}</div>;
}
