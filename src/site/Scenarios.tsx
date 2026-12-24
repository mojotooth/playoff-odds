import type { Condition } from "../engine/conditions.ts";
import type { Status } from "../engine/proof.ts";
import type { Scenarios as Data } from "../engine/scenarios.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { phrase } from "./phrase.ts";

export function Ways({ sets, games, follow, want }: { sets: Condition[][]; games: Map<string, Game>; follow: TeamId; want: "in" | "out" }) {
  return <ul class="ways">{sets.map((s, i) => <li key={i}>{s.map((c, k) => <span key={k}>{k > 0 && <b> and </b>}{phrase(c, games, follow, want)}</span>)}</li>)}</ul>;
}
export function Scenarios({ team, status, now, games }: { team: TeamId; status: Status; now?: Data; games: Map<string, Game> }) {
  const us = city(team);
  if (status !== "open") return <p>{us} {status === "clinched" ? "has clinched a playoff place." : "is out of the playoffs."}</p>;
  if (!now) return null;
  return <>
    {now.clinch.length > 0 && <><h3>{us} clinches if any one of these happens</h3><Ways sets={now.clinch.slice(0, 8)} games={games} follow={team} want="in" /></>}
    {now.eliminate.length > 0 && <><h3>{us} is out if any one of these happens</h3><Ways sets={now.eliminate.slice(0, 8)} games={games} follow={team} want="out" /></>}
    {!now.clinch.length && !now.eliminate.length && <p>{now.quiet ? `${us} can't clinch or be knocked out yet.` : "No short list of results settles it that night, but a longer combination might."}</p>}
    {now.magic !== null && now.magic <= 60 && <p>{now.magic === 1 ? "One more point guarantees" : `${now.magic} more points guarantee`} a place, whatever anyone else does.</p>}
  </>;
}
