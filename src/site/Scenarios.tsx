import type { Condition } from "../engine/conditions.ts";
import type { Status } from "../engine/proof.ts";
import type { Scenarios as Data } from "../engine/scenarios.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { phrase } from "./phrase.ts";

export function Ways({ sets, games, follow, want }: { sets: Condition[][]; games: Map<string, Game>; follow: TeamId; want: "in" | "out" }) {
  return <ul class="ways">{sets.map((s, i) => <li key={i}>{s.map((c, k) => <span key={k}>{k > 0 && <b> and </b>}{phrase(c, games, follow, want)}</span>)}</li>)}</ul>;
}
export function Scenarios({ team, status, least, now, games }: { team: TeamId; status: Status; /** Whether at least a play-in game is sure, where there is one. */ least?: Status; now?: Data; games: Map<string, Game> }) {
  const us = city(team);
  if (status !== "open") return <p>{us} {status === "clinched" ? "has clinched a playoff place." : "is out of the playoffs."}</p>;
  if (!now) return null;
  if (now.playIn?.locked) return <p>{us} is locked into the play-in. No game before it can change that.</p>;
  const two = now.playIn, some = two && least === "open" ? two.clinch : [], sure = (n: number, unit: string, what: string) => <p>{n === 1 ? `One more ${unit} guarantees` : `${n} more ${unit}s guarantee`} {what}, whatever anyone else does.</p>;
  return <>
    {two && least === "clinched" && <p>{us} has clinched at least the play-in.</p>}
    {now.clinch.length > 0 && <><h3>{us} clinches{two && " a playoff place"} if any one of these happens</h3><Ways sets={now.clinch.slice(0, 8)} games={games} follow={team} want="in" /></>}
    {some.length > 0 && <><h3>{us} clinches at least the play-in if any one of these happens</h3><Ways sets={some.slice(0, 8)} games={games} follow={team} want="in" /></>}
    {now.eliminate.length > 0 && <><h3>{us} is out if any one of these happens</h3><Ways sets={now.eliminate.slice(0, 8)} games={games} follow={team} want="out" /></>}
    {!now.clinch.length && !now.eliminate.length && !some.length && <p>{now.quiet ? `${us} can't clinch or be knocked out yet.` : "No short list of results settles it that night, but a longer combination might."}</p>}
    {now.magic !== null && now.magic <= 60 && sure(now.magic, two ? "win" : "point", two ? "a top-six place, straight into the playoffs" : "a place")}
    {two && least === "open" && two.magic !== null && sure(two.magic, "win", "at least the play-in")}
  </>;
}
