# MLS Playoff Odds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the 2027 MLS Sprint Season to the site, with everything the NHL has, before it opens on February 19, 2027.

**Architecture:** MLS gets its own rules, simulation and proof, because draws, three-point wins and goal difference change all three. The page, graph, job, scenario search and safety checks are shared through one small `League` interface. NHL behavior must not change.

**Tech Stack:** As the NHL: TypeScript, Preact, Vite, Vitest, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-23-playoff-odds-design.md`

## What you'll be able to see, and when

| After task | You can look at |
|---|---|
| 4 | Nothing visual: the rules match four finished MLS seasons |
| 7 | A replay of the 2026 season on a soccer pitch |
| 9 | Scenarios, "what if" with draws, and every finish |
| 10 | MLS live beside the NHL, every team level at 53% until February 19 |

## Facts this rests on

- 30 teams, 15 per conference. 14 games each, all within the conference, each opponent once. Season February 19 to May 8. Checked against ESPN's schedule: 210 games, 14 per team, none across conferences.
- Top eight per conference qualify. Every playoff game, MLS Cup included, is hosted by the team higher in the Supporters' Shield standings. Assumed until MLS shows the bracket: first plays eighth, so the top four host in round one.
- ESPN's results rebuilt its published tables exactly for 2023 to 2026 (points, wins, goals, order). No two teams in a conference finished level past goals scored in those seasons.
- 24% to 30% of games were drawn in each of those seasons.
- 2027 tiebreakers aren't published. For 2026, two official MLS pages disagree: the competition guidelines put head-to-head fourth, and the November news article leaves it out.

## Global Constraints

- "Clinched" and "eliminated" must be proven, never inferred from a simulation.
- Everyone starts level: 8 of 15, or 53%. No ratings carried over from 2026.
- No betting data is read, stored or shown. Visitors never contact ESPN.
- Simulation: 50,000 seasons per update; 10,000 for "what if", within 3 seconds on a mid-range phone.
- Every possible finish unlocks at 1,048,576 combinations or fewer: 12 games.
- Existing NHL links, favorites and data addresses keep working.
- The look follows the NHL page, on a pitch. Works at 360px wide.

## Review Focus

1. **A tie that reaches step four**, where the official pages disagree: shown as undecided, never settled. Task 1.
2. **Goal difference still open:** level on points and wins is never called clinched while goals can change it. Task 3.
3. **Same letters, two leagues** (MIN, COL, DAL, CHI, SEA and others): colors, favorites and links never cross. Task 6.
4. **A points deduction:** ESPN lists them, so the table check must allow for one. Task 4.
5. **Before the first game:** page, graph and "what if" all work with no results. Task 10.

## Files

```
src/engine/league.ts        League interface: outcomes, points, phrases, spots, engine functions
src/engine/nhl.ts           wraps the existing NHL engine, unchanged inside
src/engine/mls/rules.ts     conferences, tiebreakers, who gets in, per season
src/engine/mls/scores.ts    score model
src/engine/mls/simulate.ts  odds, seeds, swings, points table
src/engine/mls/proof.ts     clinched / eliminated / open
src/engine/mls/finishes.ts  every possible finish
src/engine/mls/params.ts    fitted numbers
src/site/surfaces.tsx       rink and pitch
src/site/colors.ts          looks keyed by league, then team
public/data/mls/2027/       same four files as the NHL
```

---

### Task 1: MLS records, tiebreakers and qualification

**Files:** Create `src/engine/mls/rules.ts`; Test `tests/engine/mls-rules.test.ts`

**Interfaces, produces:**

```ts
export type MlsOutcome = "H" | "D" | "A";
export interface MlsGame { id: string; date: string; home: TeamId; away: TeamId; tbd?: true; outcome?: MlsOutcome; homeGoals?: number; awayGoals?: number }
export interface MlsRec { gp: number; w: number; d: number; l: number; pts: number; gf: number; ga: number }
export interface MlsRules { season: string; places: number; hosts: number; conferences: Record<string, TeamId[]> }
export interface MlsFinish { in: boolean; seed: number; shield: number; undecided: boolean; seedUndecided: boolean }
export function mlsRecords(teams: TeamId[], games: MlsGame[], deductions?: Record<TeamId, number>): Map<TeamId, MlsRec>
export function mlsFinish(rules: MlsRules, recs: Map<TeamId, MlsRec>, goalsKnown?: boolean): Map<TeamId, MlsFinish>
export const MLS_RULES: Record<string, MlsRules>  // "2023".."2027"; places 9 before 2027, 8 in 2027
```

Order: points, wins, goal difference, goals scored. Anything still level is undecided. With `goalsKnown` false, undecided starts after wins.

- [ ] Tests: a win is 3 and a draw 1 each; one test per step; level through goals scored is `undecided` only when it decides a place; the Shield ranks all 30; eighth is in and ninth is out for 2027.
- [ ] Fail, implement, pass, commit "Add MLS rules".

### Task 2: Scores and simulation

**Files:** Create `scores.ts`, `simulate.ts`, `params.ts` in `src/engine/mls/`, `scripts/fit-mls.ts`; Tests to match

**Interfaces, produces:**

```ts
export interface MlsParams { homeGoals: number; awayGoals: number; attackShrink: number; defenceShrink: number; drawLift: number }
export interface MlsSwing { gameId: string; home: number; draw: number; away: number }  // the team's odds after each result
export interface MlsSimResult { playoffs: Map<TeamId, number>; host: Map<TeamId, number>; seeds: Map<TeamId, number[]>; shield: Map<TeamId, number>;
  byPoints: Map<TeamId, Map<number, { n: number; in: number }>>; swings: Map<TeamId, MlsSwing[]>; own: Map<string, { home: number[]; away: number[] }> }
export function simulateMls(o: { rules: MlsRules; games: MlsGame[]; mode: Mode; params: MlsParams; runs: number; seed: number; swingDate?: string }): MlsSimResult
```

- Each game gets a score: goals for each side from a Poisson draw around attack, defence and home edge, with `drawLift` matching how often low scores end level. Ratings are pulled toward average, and each simulated season draws its own, as in the NHL.
- Coin mode treats teams alike, with no home edge, and keeps the league's draw rate.
- Swings are kept when best minus worst passes the NHL's noise test. Picked games never change ratings.
- `fit-mls.ts` fits on 2023 to 2025 and checks 2026.

- [ ] Tests: same seed, same answer; every team 53% ± 2.5 before the season in both modes; 16 places every run; simulated draws, home wins and goals within 2 points or 0.1 goals of 2023 to 2025; one game deciding one place gives the right three swings; fast path agrees with `mlsFinish` on 40 finished seasons; 10,000 runs under 1.5 s.
- [ ] Calibration on 2026: teams given 60% to 80% make it 60% to 80% of the time overall. Print the table.
- [ ] Commit "Simulate MLS seasons".

### Task 3: Proof

**Files:** Create `src/engine/mls/proof.ts`; Test `tests/engine/mls-proof.test.ts`

**Interfaces, produces:** `mlsStatus(rules, games, team, goal: "playoffs" | "host" | "first", suppose?): Status`

Same two questions as the NHL: can enough rivals finish level or above at once, and can enough be held below? A three-way result makes an exact answer costly, so:

1. **Loose bound.** Let any split of 3 points settle a game between rivals (at least 2 when holding teams down). If even that is impossible, the answer is proven.
2. **Exact search** over home, draw, away, with a limit of 200,000 steps. No answer in time means "open".

A rival level on points loses the tie only if its most possible wins are fewer than the team's fewest. Otherwise level counts against the claim.

- [ ] Tests: two rivals who meet can't both win; a draw that helps neither; level on points with wins still open stays "open"; **exhaustive check** on 320 small leagues, tried with every result and with extreme scores. Never wrong, and at least 85% of settled cases proven.
- [ ] Fail, implement, pass, commit "Prove MLS clinching".

### Task 4: Real seasons and the feed

**Files:** Modify `src/data/espn.ts`, `src/data/season.ts`; Create `tests/fixtures/past/mls-<year>.json`; Test `tests/engine/mls-history.test.ts`

Generalise the ESPN reader with a league path, accepted season labels (`regular-season`, `sprint-season`) and a result parser: "FT" or `STATUS_FULL_TIME`, level scores allowed. One day at a time, since ranges are refused. Events with teams outside the league (all-star games) are dropped.

`reconcile` takes a list of sources. MLS has only ESPN, so its games are checked against ESPN's own table. That catches missing or altered games, but not an error in both. Published `deductions` are applied before comparing.

- [ ] Try the league's own data service once. If it is open and stable, add it as the second source; if not, record that in this plan.
- [ ] Tests for 2023 to 2026: records and conference order match; qualifiers match; for the last 40 days, proven statuses are never contradicted by the final table. An unknown final label names the game. One deduction passes the check.
- [ ] Commit "Read and verify MLS seasons".

### Task 5: The League interface

**Files:** Create `src/engine/league.ts`, `src/engine/nhl.ts`; Modify `src/job/build.ts`, `src/job/update.ts`, `src/job/files.ts`, `src/engine/conditions.ts`, `src/engine/scenarios.ts`

**Interfaces, produces:**

```ts
export interface League { id: "nhl" | "mls"; name: string; starts: string /* MM-DD handover */; seasons: string[];
  teams(season: string): TeamId[]; conferences(season: string): Record<string, TeamId[]>;
  outcomes: string[]; needs: Record<string, (g: AnyGame, team: TeamId) => string[]>;
  simulate(...): SimSummary; status(...): Status; supposed(...): Status; finishes(...): Finishes; scenarios(...): Scenarios; }
export const LEAGUES: Record<string, League>
```

`npm run update` handles every league in turn. One league failing its check never stops or alters another; the run still ends in failure so GitHub sends the email.

- [ ] Test first: NHL output for a fixed season and seed is byte-for-byte the same before and after. All existing tests pass unchanged.
- [ ] Test: with MLS's feed down, NHL files update and MLS files stay, with a problem noted.
- [ ] Commit "Run more than one league".

### Task 6: Two leagues on one page

**Files:** Modify `src/site/store.ts`, `src/site/App.tsx`, `src/site/colors.ts`, `src/site/picks.ts`; Create `src/site/surfaces.tsx`

- NHL and MLS at the top become links: `?league=mls`. No `league` means NHL, so every shared link still works. The last league viewed is remembered.
- Favorites are stored per league; existing ones move to the NHL.
- Colors for 30 clubs, matched to their real ones, passing the same contrast tests. "LA Galaxy" and "LAFC", "NYCFC" and "Red Bulls" are written so nobody has to guess.
- Pitch for the graph: halfway line at 50%, penalty areas at 0 and 100, center circle, corner arcs, green field with white lines. Lines keep the white casing that makes them readable.

- [ ] Tests: title never touches odds for any club at six widths; Minnesota in one league never colors or selects the other; an old NHL link opens the NHL; favorites survive the change.
- [ ] Send screenshots for approval. Commit "Add MLS page and pitch".

### Task 7: MLS sections

**Files:** Modify `RootFor.tsx`, `TeamDetail.tsx`, `Standings.tsx`

- **Root for:** the best result first, which may be "Seattle and Portland draw", then the odds after each of the three results.
- **Where they finish:** seeds 1 to 8, hosting in round one, first in the conference, Supporters' Shield, misses.
- **Standings:** record as wins-draws-losses, plus goal difference. League view is one table per conference with the line under eighth.
- **Biggest games left:** win, draw and loss.

- [ ] Tests on a replay of 2026: a draw can lead the rooting list; the table matches the real order; fits at 360px.
- [ ] Commit "Fill in the MLS page".

### Task 8: Scenarios and every finish

**Files:** Create `src/engine/mls/finishes.ts`; Modify `src/site/phrase.ts`, `Finishes.tsx`

- Conditions: "wins", "wins or draws", "draws". For a rival that must slip, say "Seattle doesn't win", not "Portland wins or draws".
- Three results per game. Teams level on points and wins go to goals, and count as undecided unless goals are already settled.
- For those, show today's goal-difference gap: "level with Austin on points and wins. Austin is 3 goals better today."

- [ ] Tests: brute-force agreement on 45 small leagues; every scenario true in every ending on 60; the last days of 2023 to 2026 include the real finish.
- [ ] Commit "Add MLS scenarios and finishes".

### Task 9: What if with draws

**Files:** Modify `WhatIf.tsx`, `worker.ts`, `picks.ts`

Home, Draw and Away buttons in place of the OT box. Links use `_H`, `_D`, `_A` and carry `league=mls`. Picked games have no score, so goal difference for them is simulated around the picked result.

- [ ] Tests: a draw round-trips through a link; three draws in a row move the odds; under 3 seconds on a slowed CPU; NHL "what if" unchanged.
- [ ] Commit "Add draws to what if".

### Task 10: Go live and review

- [ ] Run the update for real. Expect 210 games, all 30 teams at 53% ± 2.5, and next games on February 19.
- [ ] Independent review of the MLS work, with the never-wrong promise as its first target. Fix what matters, each with a failing test first.
- [ ] Publish. Check the live page, a shared MLS link and an old NHL link.
- [ ] In the week of February 15: look for the 2027 tiebreakers and update the rules if they are out.
- [ ] After opening weekend: confirm the table check passed and the graph has its first days.

## Decisions made here

- Leagues Cup and Champions Cup places aren't tracked. Easy to add later.
- No extra Saturday update. A day only counts once all its games are over, so the late run is enough.
- A tie past goals scored is undecided even if head-to-head would settle it, until MLS publishes one clear 2027 list.

---

## Progress and rulings

- Tasks 1 to 9 and the independent review are done on branch `mls`. Approved and live.
- NHL output for three dates is byte-for-byte what it was before the split into leagues.
- Ruling: goal difference is kept as a range while scores are unknown (a win adds at least one, a draw nothing), so "undecided" appears only where a score could change the answer.
- Ruling: the exact search and the choice of rivals share one limit of 200,000 steps per question. Past it the answer is "open". 98% of settled cases in small leagues are still recognised.
- Ruling: above 100,000 finishes, the shortest routes are limited to three conditions, to keep the update quick.
- Ruling: a new season takes over two weeks before its first game (February 5, 2027). Until then the finished 2026 season stays up, as asked, and is not fetched again.
- Finding: across 2023 to 2026, team strength predicted no better than coin flips (Brier 0.138 each). Teams given about 75% made it 65% of the time; 45% made it 47%. Kept as the default because it is no worse and explains results better.
- Finding: no second MLS score source yet. Results are checked against ESPN's own table.

### Independent review

No false clinch or elimination in about 12 million brute-forced endings and 9,000 full-league claims. NHL output unchanged in 1,402 comparisons. Fixed: "can't clinch or be knocked out yet" was sometimes untrue in both leagues, and is now said only when proven; away teams were told to hope for a draw when a win was as good; stale opening-day text; a past date for undated games; blank bullets; `--season` without `--league`; the number of places is no longer fixed in the page.

- Ruling: results ESPN labels strangely (a forfeit, say) still stop the MLS update, on purpose. `OVERRIDES` in `src/data/espn.ts` settles one by hand.
- Ruling: the record reads wins-losses-draws, as US fans expect.
- Ruling: soccer lists the home team first, and says so.

- Live on the public site December 23, 2026 (`mls` merged into `main`). Colors follow trucolor.net; Chicago red and San Diego Azul by request.
