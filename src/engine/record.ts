import type { Game, Rec, TeamId } from "./types.ts";

export function records(teams: TeamId[], games: Game[]): Map<TeamId, Rec> {
  const out = new Map(teams.map(t => [t, { gp: 0, w: 0, l: 0, otl: 0, pts: 0, rw: 0, row: 0, gf: 0, ga: 0 } as Rec]));
  for (const g of games) {
    if (!g.outcome) continue;
    const h = out.get(g.home), a = out.get(g.away);
    if (!h || !a) throw new Error(`Unknown team in game ${g.id}: ${g.away} at ${g.home}`);
    const [win, lose] = g.outcome[0] === "H" ? [h, a] : [a, h], how = g.outcome[1];
    win.gp++; lose.gp++;
    win.w++; win.pts += 2;
    if (!how) win.rw++;
    if (how !== "S") win.row++;
    if (how && !g.lostPoint) { lose.otl++; lose.pts++; } else lose.l++;
    const hg = g.homeGoals ?? 0, ag = g.awayGoals ?? 0;
    h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
  }
  return out;
}

/** The schedule as it stood once every game through `date` was over. */
export const asOf = (games: Game[], date: string): Game[] => games.map(g => g.date <= date ? g : { id: g.id, date: g.date, home: g.home, away: g.away, ...(g.tbd ? { tbd: true as const } : {}), ...(g.playIn ? { playIn: true as const } : {}) });
