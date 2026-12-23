// Saves finished seasons as test fixtures: results, final standings, and the league's own clinch marks for the last 30 days.
import { writeFileSync } from "node:fs";
import { fetchNhlSeason, fetchNhlStandings } from "../src/data/nhlApi.ts";
for (const s of process.argv.slice(2)) {
  const { games, start, end } = await fetchNhlSeason(s), final = await fetchNhlStandings(end), marks: Record<string, Record<string, string>> = {};
  for (let i = 30; i >= 0; i--) {
    const d = new Date(Date.parse(end) - i * 864e5).toISOString().slice(0, 10);
    marks[d] = Object.fromEntries((await fetchNhlStandings(d)).filter(r => r.clinch).map(r => [r.team, r.clinch!]));
  }
  writeFileSync(`tests/fixtures/past/${s}.json`, JSON.stringify({ season: s, start, end, games: games.map(g => [g.id, g.date, g.home, g.away, g.outcome, g.homeGoals, g.awayGoals]), final, marks }));
  console.log(s, start, end, games.length, final.length);
}
