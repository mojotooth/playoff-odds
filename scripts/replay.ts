// Builds site data for a past season as it stood on a date: npx tsx scripts/replay.ts 2025-26 2026-04-11 out/dir [runs]
import { withIds } from "../src/data/season.ts";
import { NHL_RULES } from "../src/engine/rules/nhl.ts";
import { asOf } from "../src/engine/record.ts";
import { build } from "../src/job/build.ts";
import { write } from "../src/job/files.ts";
import { past } from "../tests/past.ts";
const [season, date, dir, runs = "2000"] = process.argv.slice(2), games = asOf(withIds(past(season).games), date), out = build(NHL_RULES[season], games, null, date, { today: Number(runs), past: Math.min(Number(runs), 2000) });
write(dir, "season.json", { season, games }); write(dir, "odds.json", out.odds); write(dir, "today.json", out.today); write(dir, "status.json", { updatedAt: `${date}T23:30:00-07:00`, source: "nhl" });
