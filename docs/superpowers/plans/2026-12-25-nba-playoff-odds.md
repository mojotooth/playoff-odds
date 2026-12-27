# NBA Playoff Odds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the 2026-27 NBA season, play-in included, well before it ends on April 11, 2027.

**Architecture:** The NBA gets its own rules, simulation and proof in `src/engine/nba/`, behind the existing `League` interface. The page gains a second, smaller number and two lines in the standings. NHL and MLS behavior must not change.

**Tech Stack:** As the NHL and MLS: TypeScript, Preact, Vite, Vitest, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-23-playoff-odds-design.md`

## What you'll be able to see, and when

| After task | You can look at |
|---|---|
| 2 | Nothing visual: the rules match four finished NBA seasons |
| 6 | A private preview on a basketball court, with both numbers |
| 7 | Clinching, "what if", every finish, and the play-in |
| 8 | The NBA live beside the NHL and MLS |

## Facts this rests on

Checked December 25, 2026.

- 30 teams, 15 per conference, five per division, 82 games. Season ends April 11, play-in April 13 to 16, playoffs start April 17.
- Top six per conference go straight in. Seventh hosts eighth: the winner is the 7 seed. Ninth hosts tenth: the loser is out. The loser of the first game hosts the winner of the second for the 8 seed.
- NBA.com lists this season's tiebreakers.
  - **Two teams:** head-to-head; division winner; division record (same division only); conference record; record against postseason-eligible teams in the conference, then in the other conference; point difference.
  - **Three or more:** division winner; record among the tied teams; division record (if all share one); conference record; record against postseason-eligible teams in the conference; point difference.
  - Division winners are settled first. Teams still level after a partial break start over with the list for their number. Then a random drawing.
  - Postseason-eligible includes teams tied for one of the conference's ten best records.
- ESPN's feed has final scores, the schedule through April 11, and the standings. It labels the NBA Cup final, which doesn't count. The other Cup games do.

## Global Constraints

- "Clinched" and "eliminated" must be proven, never inferred from a simulation, and must say which: a playoff spot or at least the play-in.
- **Big number:** chance of the real bracket. **Small line:** chance of the top ten, worded "58% to reach at least the play-in". Never lower than the big number.
- The small line hides once a team has clinched the top six or can't reach the top ten.
- The graph follows the big number only.
- Everyone starts level: 8 of 15 (53%) for the playoffs and 10 of 15 (67%) for the play-in. No ratings from last season.
- No betting data is read, stored or shown. Visitors never contact ESPN.
- Simulation: 50,000 seasons per update; 10,000 for "what if", within 3 seconds on a mid-range phone.
- Every possible finish unlocks at 1,048,576 combinations or fewer: 20 games.
- Existing NHL and MLS links, favorites, data addresses and odds don't change. Works at 360px wide.

## Review Focus

1. **Three or more teams level**, partly broken, then restarted with a different list. Task 1.
2. **Who counts as postseason-eligible** when teams are level for tenth: that depends on the standings being settled. Task 1.
3. **Tenth place safe but sixth still open:** never worded as having made the playoffs. Tasks 4 and 6.
4. **The days of the play-in:** regular season over, spots still open. The number must keep moving, and a team that loses its last play-in game drops to 0. Task 7.
5. **The Cup final** counted by mistake gives two teams 83 games. Task 2.

## Files

```
src/engine/nba/rules.ts     divisions, tiebreakers, play-in, per season
src/engine/nba/simulate.ts  odds for both numbers, seeds, swings, wins table
src/engine/nba/proof.ts     top six / top ten / out / open
src/engine/nba/finishes.ts  every possible finish
src/engine/nba/params.ts    fitted numbers
scripts/fit-nba.ts          fits them on past seasons
src/engine/league.ts        adds the NBA
src/data/espn.ts, season.ts adds NBA scores and the standings check
src/site/                   court, colors, second number, two lines
public/data/nba/2026-27/    same four files as the others
```

---

### Task 1: Records, tiebreakers and play-in

**Files:** Create `src/engine/nba/rules.ts`; Test `tests/engine/nba-rules.test.ts`

**Interfaces, produces:**

```ts
export interface NbaRules { season: string; direct: 6; playIn: 10; conferences: Record<string, Record<string, TeamId[]>> }
export interface NbaRec { gp: number; w: number; l: number; diff: number }
/** place is 1 to 15. undecided: the place rests on point difference or a drawing. */
export interface NbaFinish { place: number; divisionWinner: boolean; undecided: boolean }
export function nbaRecords(teams: TeamId[], games: Game[]): Map<TeamId, NbaRec>
export function nbaFinish(rules: NbaRules, games: Game[], marginsKnown?: boolean): Map<TeamId, NbaFinish>
/** Seeds 7 and 8 from places 7 to 10 and the play-in games so far; null while open. */
export function playIn(places: [TeamId, TeamId, TeamId, TeamId], results: Game[]): { seven: TeamId | null; eight: TeamId | null; out: TeamId[] }
export const NBA_RULES: Record<string, NbaRules>  // "2022-23" to "2026-27"
```

- [ ] Tests: one per step of each list; a three-way tie partly broken that restarts as two; a division title settled first and not reused elsewhere; a tie for tenth widens the eligible teams; all four play-in paths.
- [ ] Fail, implement, pass, commit "Add NBA rules".

### Task 2: Scores, and proof against past seasons

**Files:** Modify `src/data/espn.ts`, `src/data/season.ts`, `scripts/fetch-past.ts`; Create `tests/fixtures/past/nba-*.json`; Tests to match

- [ ] Fetch 2022-23 to 2025-26 once, with pauses, and save them. Keep play-in games apart from the regular season.
- [ ] Skip games ESPN labels as the Cup final. If a past season lacks the label, leave the game out by its number.
- [ ] Tests: every team has 82 games; records, order, top six and play-in teams match ESPN for all four seasons; the seeds after the play-in match.
- [ ] `reconcileNba(espn, table, rules, today, last): Check` compares wins, losses and point difference with ESPN's standings. On a mismatch the last good version stays.
- [ ] Commit "Read NBA scores".

### Task 3: Simulation

**Files:** Create `simulate.ts`, `params.ts` in `src/engine/nba/`, `scripts/fit-nba.ts`; Tests to match

Each game is won by one side, with chances from home court and point difference so far. Ties are broken by the real rules. A tie that reaches point difference uses today's difference plus the likely spread of what's left. Play-in games are simulated the same way.

- [ ] `simulateNba({ rules, games, mode, params, runs, seed, swingDate })` returns, per team: `playoffs`, `atLeastPlayIn`, `direct`, places 1 to 15, wins table, swings, own games.
- [ ] Tests: per conference `playoffs` totals 8, `atLeastPlayIn` 10 and `direct` 6; `playoffs` never exceeds `atLeastPlayIn`; before the season every team is within 2 points of 53% and 67%; same seed, same answer; 50,000 seasons within 20 seconds.
- [ ] Compare with coin flips on the four past seasons and record the result, whatever it is.
- [ ] Commit "Simulate the NBA".

### Task 4: Proof

**Files:** Create `src/engine/nba/proof.ts`; Test `tests/engine/nba-proof.test.ts`

- [ ] `nbaStatus(rules, games, team): { top6: Status; top10: Status }`, where `Status` is clinched, eliminated or open. Anything that could rest on point difference stays open.
- [ ] Two teams level with their season series settled may be called. A tie that could involve more teams may only be called if every order agrees.
- [ ] Test: compare with every possible ending of thousands of small made-up leagues. No false call allowed. Replay the four past seasons and record how many days late each call is.
- [ ] Commit "Prove NBA clinches".

### Task 5: Scenarios and every finish

**Files:** Create `src/engine/nba/finishes.ts`; Modify `src/engine/scenarios.ts`, `src/job/files.ts`; Tests to match

- [ ] Scenarios for three things: clinch a playoff spot, clinch at least the play-in, be knocked out. "Can't clinch tonight" only when proven.
- [ ] Every finish, listed by top six, play-in and out, from 20 games down.
- [ ] Test both against brute force. Commit "Add NBA scenarios".

### Task 6: The page, and a preview to approve

**Files:** Modify `src/engine/league.ts`, `src/job/files.ts`, `src/site/{App,Standings,TeamDetail,Scenarios,surfaces,colors}.tsx|ts`, `styles.css`; Create `tests/site/nba.spec.ts`

- [ ] `TeamToday` gains optional `playIn?: number`; `TableGroup.cut` becomes a list, so lines fall below sixth and tenth.
- [ ] A court for the graph. Team colors from trucolor.net's NBA page, one main color each. The two Los Angeles teams are named "LA Lakers" and "LA Clippers".
- [ ] Tests: the small line shows, hides when it should, and never moves the graph while the season plays; no overflow at 360px; NHL and MLS odds files are byte-for-byte the same as before.
- [ ] **Stop: make a private preview and get approval of the look.**

### Task 7: The play-in days

**Files:** Modify `src/data/espn.ts`, `src/job/build.ts`, `src/site/{RootFor,WhatIf}.tsx`; Tests to match

- [ ] From April 12 the page reads play-in games, shows them in "Root for" and "What if", and moves the big number to 0 or 100 as they finish.
- [ ] Test by replaying April 2026 day by day. Commit "Follow the play-in".

### Task 8: Review and launch

- [ ] Independent review of the whole branch, Review Focus included. Fix what matters, each with a failing test first.
- [ ] **Stop: get the go-ahead, then publish.** Check the live page, a shared NBA link, and old NHL and MLS links.

## Progress and rulings

- Ruling: the big number means the real bracket, with play-in games simulated, so it means the same as in the NHL and MLS.
- Ruling: one line on the graph. A second would crowd it.
- Tasks 1 to 7 and the independent review are done on branch `nba`. Next: go live.
- Rules: records, order, play-in teams and final seeds match the league for 2022-23 to 2025-26. ESPN's game scores and its standings differ by a point or two of point difference for some teams, so the live check allows 5.
- Proof: no false call in 95,000 small-league endings or 4,157 real ones.
- Model: teams given about 75% made the playoffs 74% of the time, and 25% came out at 30%. Coin flips scored about the same overall (Brier 0.103 against 0.106) but were lopsided: 25% came out at 10%.
- Ruling: Golden State and Indiana are yellow, Memphis light blue, Phoenix orange and Portland red, though trucolor lists another color first.
- Ruling: standings one game behind on the night don't fail the update.

### Independent review

No false claim in 2.29 million endings and 154,044 calls, using a separately written version of the tiebreakers. NHL and MLS output unchanged. Fixed: looking back at the play-in days could say "Clinched a top-six place" for a team that came through the play-in; the standings request now names the regular season; teams locked into the play-in are told so; a place resting on a point difference of 5 or less stays open; settled places read 100% and 0%; a play-in team with no opponent yet no longer has "No games left".

- Deferred: a game cancelled and never replayed would leave the play-in open. It needs a "cancelled" override and percentages in the finish list. It last mattered in 2013.
