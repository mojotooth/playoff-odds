import { allowed } from "../engine/conditions.ts";
import type { Scenarios } from "../engine/scenarios.ts";
import type { TeamToday } from "../job/files.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds } from "./format.ts";

export function Range({ lo, hi, now }: { lo: number; hi: number; now: number }) {
  return <div class="sw" aria-hidden="true"><i style={{ left: `${lo * 100}%`, width: `${Math.max(1, (hi - lo) * 100)}%` }} /><u style={{ left: `${now * 100}%` }} /></div>;
}
const swing = (a: number, b: number) => `${((a - b) * 100).toFixed(1)} point swing`;

/** Which of home win, draw and away win to hope for. Gaps under half a point are noise, so a team's own win comes first. */
export function pull(g: Game, three: [number, number, number], team: TeamId): { best: number[]; text: string } {
  const top = Math.max(...three), own = g.home === team ? 0 : g.away === team ? 2 : -1, side = (k: number) => city(k === 0 ? g.home : g.away);
  let best = [0, 1, 2].filter(k => three[k as 0 | 1 | 2] === top);
  if (own >= 0 && three[own as 0 | 2] > top - 0.005 && !best.includes(own)) best = [own];
  if (best.length > 1 && best.includes(1)) { const win = best.find(k => k !== 1)!; return { best, text: own >= 0 && win === own ? `${side(own)} to win or draw` : `${side(2 - win)} not to win` }; }
  const k = best[0];
  return { best: [k], text: k === 1 ? `${city(g.home)} and ${city(g.away)} to draw` : `${side(k)} over ${side(2 - k)}` };
}

export function RootFor({ team, now, games, night }: { team: TeamId; now: TeamToday; games: Map<string, Game>; night?: Scenarios }) {
  if (!now.swings.length) return <p class="sub">No game that day moves {city(team)}'s odds enough to matter.</p>;
  return <div>{now.swings.slice(0, 8).map(s => {
    const g = games.get(s.gameId)!;
    if (s.three) {
      const names = [`${city(g.home)} win`, "Draw", `${city(g.away)} win`], { best, text } = pull(g, s.three, team);
      const sure = night?.clinch.some(c => c.length === 1 && c[0].gameId === g.id && best.every(k => allowed(c[0], g).includes((["H", "D", "A"] as const)[k])));
      return <div class="g" key={s.gameId}><p><strong>{text}</strong><em>{sure ? "Clinches" : odds(s.ifWin)}</em></p>
        <Range lo={s.ifLose} hi={s.ifWin} now={now.playoffs} />
        <div class="three">{names.map((n, i) => <span key={n} class={best.includes(i) ? "best" : ""}>{n}<b>{odds(s.three![i])}</b></span>)}</div></div>;
    }
    const other = g.home === s.root ? g.away : g.home;
    return <div class="g" key={s.gameId}><p><strong>{city(s.root as TeamId)} over {city(other)}</strong><em>{night?.clinch.some(c => c.length === 1 && c[0].gameId === s.gameId && c[0].team === s.root && c[0].needs !== "regWin") ? "Clinches" : odds(s.ifWin)}</em></p>
      <Range lo={s.ifLose} hi={s.ifWin} now={now.playoffs} />
      <small><span>{odds(s.ifLose)} if {city(other)} wins</span><span>{swing(s.ifWin, s.ifLose)}</span></small></div>;
  })}</div>;
}
