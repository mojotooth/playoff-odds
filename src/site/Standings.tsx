import { useState } from "preact/hooks";
import type { TableGroup } from "../engine/league.ts";
import type { Status } from "../engine/proof.ts";
import type { Rec, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds, signed } from "./format.ts";

export interface Line { team: TeamId; rec: Rec & { d?: number }; p: number; status: Status }
type View = "odds" | "league";
const KEY = "playoff-odds:standings";
const saved = (): View => { try { return localStorage.getItem(KEY) === "league" ? "league" : "odds"; } catch { return "odds"; } };

/** By odds, or in the league's own order. */
export function Standings({ lines, groups, draws, follow, onPick }: { lines: Line[]; groups: TableGroup[]; draws: boolean; follow: TeamId; onPick(t: TeamId): void }) {
  const [view, setView] = useState<View>(saved);
  const choose = (v: View) => { setView(v); try { localStorage.setItem(KEY, v); } catch { /* kept for this visit only */ } };
  const byTeam = new Map(lines.map(l => [l.team, l])), goals = draws && view === "league";
  const shown: TableGroup[] = view === "league" ? groups : [{ name: "", teams: [...lines].sort((a, b) => b.p - a.p || b.rec.pts - a.rec.pts).map(l => l.team) }];
  return <><div class="modes" role="group" aria-label="Order of the standings">{([["odds", "By odds"], ["league", "League standings"]] as const).map(([v, n]) => <label key={v}><input type="radio" name="standings" checked={view === v} onChange={() => choose(v)} />{n}</label>)}</div>
    {shown.map(g => <div key={g.name} role="group" aria-label={g.name || "Teams"} class={goals ? "goals" : ""}>{g.name && <h3>{g.name}</h3>}
      <div class="t hd"><span>Team</span><span>{draws ? "W-L-D" : "Record"}</span><span>Pts</span><span>{goals ? "GD" : "Odds"}</span><span>{goals && "Odds"}</span></div>
      {g.teams.map((t, i) => { const { rec, p, status } = byTeam.get(t)!;
        return <button class={`t${t === follow ? " on" : ""}${i === g.cut ? " cut" : ""}`} key={t} aria-pressed={t === follow} onClick={() => onPick(t)}><span>{city(t)}</span><span>{rec.w}-{rec.l}-{draws ? rec.d : rec.otl}</span><span>{rec.pts}</span>{goals ? <span>{signed(rec.gf - rec.ga)}</span> : <i style={{ "--p": `${p * 100}%` }} />}<b>{odds(p, status)}</b></button>; })}</div>)}</>;
}
