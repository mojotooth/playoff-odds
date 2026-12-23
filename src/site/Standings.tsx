import type { Rec, TeamId } from "../engine/types.ts";
import type { Status } from "../engine/proof.ts";
import { city } from "./colors.ts";
import { odds } from "./format.ts";
export interface Line { team: TeamId; rec: Rec; p: number; status: Status }
export function Standings({ lines, follow, onPick }: { lines: Line[]; follow: TeamId; onPick(t: TeamId): void }) {
  return <div><div class="t hd"><span>Team</span><span>Record</span><span>Pts</span><span>Odds</span><span /></div>
    {[...lines].sort((a, b) => b.p - a.p || b.rec.pts - a.rec.pts).map(({ team, rec, p, status }) =>
      <button class={`t${team === follow ? " on" : ""}`} key={team} aria-pressed={team === follow} onClick={() => onPick(team)}><span>{city(team)}</span><span>{rec.w}-{rec.l}-{rec.otl}</span><span>{rec.pts}</span><i style={{ "--p": `${p * 100}%` }} /><b>{odds(p, status)}</b></button>)}</div>;
}
