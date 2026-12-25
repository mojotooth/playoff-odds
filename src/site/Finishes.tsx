import type { Finishes as Data } from "../engine/finishes.ts";
import type { Status } from "../engine/proof.ts";
import type { TeamToday } from "../job/files.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { odds } from "./format.ts";
import { signed } from "./format.ts";
import { Ways } from "./Scenarios.tsx";

const n = (x: number) => x.toLocaleString("en-US");
export function Finishes({ name, follow, data, now, games, draws, gaps, playIn }: { /** The regular season is over and the play-in isn't. */ playIn?: boolean; draws: boolean; /** Today's goal difference, where that breaks ties. */ gaps?: Map<TeamId, number>; name: string; follow: TeamId; data: Data; now: Record<TeamId, TeamToday>; games: Map<string, Game> }) {
  if (playIn) return <p class="sub">The regular season is settled. The play-in decides the last two places in the {name}.</p>;
  if (!data.gamesThatMatter) return <p class="sub">Everything in the {name} is settled.</p>;
  if (!data.teams) return <p class="sub">{n(data.gamesThatMatter)} games can still change who gets in from the {name}. The full list unlocks at about {data.unlocksAt}, in the season's last days.</p>;
  const sure = (x: number): Status => x === data.total ? "clinched" : x ? "open" : "eliminated", share = (x: number) => odds(x / data.total!, sure(x));
  const rows = Object.entries(data.teams).sort((a, b) => Number(b[0] === follow) - Number(a[0] === follow) || b[1].in - a[1].in || (b[1].playIn?.count ?? 0) - (a[1].playIn?.count ?? 0));
  return <><p class="sub">{data.gamesThatMatter} games still matter, with {n(data.total!)} possible finishes. A share of finishes isn't a probability: some are far likelier than others.</p>
    {rows.map(([t, f]) => <details class="end" key={t} open={t === follow}><summary><strong>{city(t)}</strong><span>{f.playIn ? `straight in ${n(f.in)}, play-in ${n(f.playIn.count)}, out ${n(f.out)}` : `gets in ${n(f.in)}, misses ${n(f.out)}`}</span></summary>
      <div class="split" aria-hidden="true"><i style={{ width: `${f.in / data.total! * 100}%` }} />{f.playIn && <i class="half" style={{ width: `${f.playIn.count / data.total! * 100}%` }} />}</div>
      <p class="sub">{f.playIn ? `Straight in: ${share(f.in)} of finishes, with real odds of ${odds(now[t].spots.DIRECT, sure(f.in))}. ${f.in + f.playIn.count === data.total ? "At least the play-in is certain." : `At least the play-in: ${share(f.in + f.playIn.count)}, with real odds of ${odds(now[t].playIn!)}.`}` : `In ${odds(f.in / data.total!)} of finishes. Real odds: ${odds(now[t].playoffs)}.`}{f.unclear > 0 && ` ${n(f.unclear)} come down to ${f.playIn ? "point difference or a drawing" : draws ? "goal difference" : "goals or a shootout"}.`}{f.unclear > 0 && gaps && ` ${city(t)}'s is ${signed(gaps.get(t)!)} today; ${rows.filter(r => r[0] !== t && r[1].unclear > 0).map(r => `${city(r[0])}'s is ${signed(gaps.get(r[0])!)}`).join(", ")}.`}</p>
      {f.waysIn.length > 0 && <><h3>{f.playIn ? "Shortest ways straight in" : "Shortest ways in"}</h3><Ways sets={f.waysIn} games={games} follow={t} want="in" /></>}
      {f.playIn && f.playIn.ways.length > 0 && <><h3>Shortest ways to at least the play-in</h3><Ways sets={f.playIn.ways} games={games} follow={t} want="in" /></>}
      {f.waysOut.length > 0 && <><h3>Shortest ways to miss</h3><Ways sets={f.waysOut} games={games} follow={t} want="out" /></>}
    </details>)}</>;
}
