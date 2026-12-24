# Playoff odds

NHL and MLS playoff odds for every day of the season: a season graph, who to root for, clinching scenarios, "what if" and every possible finish. Made by fans, for fun. It has nothing to do with betting, and isn't affiliated with the NHL, MLS or their teams.

## How it works

A scheduled job reads final scores, checks them against the published standings, plays out the rest of the season thousands of times, and publishes plain pages. "What if" runs in your browser with the same rules code.

If the scores and standings disagree, the site keeps its last good numbers, says so, and the job fails so GitHub sends an email.

## Run it

Needs Node 22 or later.

```
npm install
npm run update     # fetch scores and work out odds
npm run dev        # open the site
npm test           # rules, odds and data checks
npm run test:site  # page checks (after npm run build)
```

`npm run update -- --rebuild` works every day out again. `npx tsx scripts/replay.ts nhl 2025-26 2026-04-12 some/folder` rebuilds a past date.

## Scores

ESPN's public scoreboard, checked against the NHL's own feed, which also stands in if ESPN's fails. Neither is an official, supported service. MLS has only ESPN, so its results are checked against ESPN's own table.

One league failing its check never stops the other. `npm run update -- --league mls` runs just one.

## A new season

**NHL:** add its divisions to `NHL_RULES` in `src/engine/rules/nhl.ts`. The job and the site switch to it on September 15. Until its rules are there, they keep showing the finished season.

**MLS:** add the season's conferences, places and dates to `MLS_RULES` in `src/engine/mls/rules.ts`.

The design and build plan are in `docs/superpowers`.
