// Builds site data for a past season as it stood on a date: npx tsx scripts/replay.ts nhl 2025-26 2026-04-11 out/dir [runs]
import { withIds } from "../src/data/season.ts";
import { LEAGUES, type LeagueId } from "../src/engine/league.ts";
import { asOf } from "../src/engine/record.ts";
import { addDays, build } from "../src/job/build.ts";
import { write } from "../src/job/files.ts";
import { mlsPast } from "../tests/mls-past.ts";
import { nbaPast } from "../tests/nba-past.ts";
import { past } from "../tests/past.ts";
const [id, season, date, dir, runs = "2000"] = process.argv.slice(2), games = asOf(withIds((id === "mls" ? mlsPast : id === "nba" ? nbaPast : past)(season).games), date).filter(g => !g.playIn || g.date <= addDays(date, 1)), out = build(LEAGUES[id as LeagueId].open(season), games, null, date, { today: Number(runs), past: Math.min(Number(runs), 2000) });
write(dir, "season.json", { season, games }); write(dir, "odds.json", out.odds); write(dir, "today.json", out.today); write(dir, "status.json", { updatedAt: `${date}T23:30:00-07:00`, source: "nhl" }); write(dir, "current.json", { season });
