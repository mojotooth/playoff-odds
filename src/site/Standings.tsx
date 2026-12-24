import { useState } from "preact/hooks";
import type { Status } from "../engine/proof.ts";
import type { Finish } from "../engine/rules/nhl.ts";
import type { Rec, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds } from "./format.ts";

export interface Line { team: TeamId; division: string; rec: Rec; p: number; status: Status; place: Finish }
type View = "odds" | "league";
const KEY = "playoff-odds:standings";
const saved = (): View => { try { return localStorage.getItem(KEY) === "league" ? "league" : "odds"; } catch { return "odds"; } };

/** By odds, or in the league's own order: the top three of each division, then the wild-card race. */
export function Standings({ lines, follow, onPick }: { lines: Line[]; follow: TeamId; onPick(t: TeamId): void }) {
  const [view, setView] = useState<View>(saved);
  const choose = (v: View) => { setView(v); try { localStorage.setItem(KEY, v); } catch { /* kept for this visit only */ } };
  const byRank = (l: Line[]) => [...l].sort((a, b) => a.place.confRank - b.place.confRank);
  const groups: { name: string; lines: Line[]; cut?: number }[] = view === "odds"
    ? [{ name: "", lines: [...lines].sort((a, b) => b.p - a.p || b.rec.pts - a.rec.pts) }]
    : [...[...new Set(lines.map(l => l.division))].map(d => ({ name: d, lines: byRank(lines.filter(l => l.division === d && l.place.spot[0] === "D")) })),
      { name: "Wild card", lines: byRank(lines.filter(l => l.place.spot[0] !== "D")), cut: lines.filter(l => l.place.spot.startsWith("WC")).length }];
  return <><div class="modes" role="group" aria-label="Order of the standings">{([["odds", "By odds"], ["league", "League standings"]] as const).map(([v, n]) => <label key={v}><input type="radio" name="standings" checked={view === v} onChange={() => choose(v)} />{n}</label>)}</div>
    {groups.map(g => <div key={g.name} role="group" aria-label={g.name || "Teams by odds"}>{g.name && <h3>{g.name}</h3>}
      <div class="t hd"><span>Team</span><span>Record</span><span>Pts</span><span>Odds</span><span /></div>
      {g.lines.map(({ team, rec, p, status }, i) =>
        <button class={`t${team === follow ? " on" : ""}${i === g.cut ? " cut" : ""}`} key={team} aria-pressed={team === follow} onClick={() => onPick(team)}><span>{city(team)}</span><span>{rec.w}-{rec.l}-{rec.otl}</span><span>{rec.pts}</span><i style={{ "--p": `${p * 100}%` }} /><b>{odds(p, status)}</b></button>)}</div>)}</>;
}
