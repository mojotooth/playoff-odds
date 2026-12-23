# NHL Playoff Odds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A live NHL site with daily playoff odds, the season graph, a nightly rooting guide, clinching scenarios, "what if" and every possible finish.

**Architecture:** One TypeScript rules engine runs in both a scheduled GitHub Actions job and the browser. The job fetches scores, checks them against published standings, and commits JSON files. A static site on GitHub Pages reads those files and runs "what if" in a Web Worker.

**Tech Stack:** Node 22, TypeScript (strict), Vite, Preact, Vitest, Playwright (page checks), GitHub Actions and Pages.

**Spec:** `docs/superpowers/specs/2026-12-23-playoff-odds-design.md`. MLS, NBA and NFL get their own plans after this one ships.

## What you'll be able to see, and when

| After task | You can look at |
|---|---|
| 5 | Nothing visual: the rules reproduce four finished seasons exactly |
| 8 | Real NHL odds for every day of this season |
| 10 | The mockup page running on real data |
| 13 | Rooting guide, clinching, what if, every finish |
| 14 | The public link, updating itself |

## Global Constraints

- "Clinched" and "eliminated" must be proven, never inferred from a simulation. Unproven odds display as `>99.9%` or `<0.1%`.
- No betting data is read, stored or shown, though ESPN's feed includes it.
- Visitors never contact ESPN or the NHL. Only the job does.
- Simulation: 50,000 seasons per update; 10,000 for "what if", answering within 3 seconds on a mid-range phone.
- Every possible finish unlocks at 1,000,000 combinations or fewer.
- Rules are stored per season. Games per team is derived from the schedule, never hard-coded.
- No accounts, cookies or trackers. Favorites live in `localStorage`, wrapped in try/catch.
- Every page carries `<meta name="robots" content="noindex">`.
- Works at 360px wide. Tap targets at least 44px. Respects reduced motion.
- The page look follows `mockup/site/index.html` and "The look" in the spec.

## Review Focus

1. **Postponed or rescheduled game** (same ID, new date): counted once, on its new date. Task 6.
2. **Feed partly down or a game stuck "in progress":** last good data stays up with its time shown. Task 7.
3. **Late West Coast game crossing midnight UTC:** belongs to the date in the eastern US, as the league lists it. Task 6.
4. **Old "what if" link after some games were played:** real results win and the page says so. Task 12.
5. **First-ever visit, no favorite and no saved data:** a team picker, not an error or a blank page. Task 10.

## Files

```
src/engine/types.ts       shared types
src/engine/record.ts      team records from results
src/engine/rules/nhl.ts   divisions, tiebreakers, who gets in
src/engine/rng.ts         seeded random numbers
src/engine/strength.ts    team strength, win chances
src/engine/simulate.ts    odds, seeds, swings, points table
src/engine/proof.ts       clinched / eliminated / unknown
src/engine/scenarios.ts   shortest clinching and elimination routes
src/engine/finishes.ts    every possible finish
src/data/espn.ts          main source
src/data/nhlApi.ts        cross-check, backup, past seasons
src/data/season.ts        merge, validate, reconcile
src/job/update.ts         scheduled entry point (also backfills)
src/site/                 page, components, worker, styles
public/data/nhl/<season>/ season.json, odds.json, today.json, status.json
tests/                    mirrors src/; tests/fixtures/ holds saved feeds
.github/workflows/update.yml
```

---

### Task 1: Project and shared types

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `src/engine/types.ts`, `src/engine/record.ts`; Test `tests/engine/record.test.ts`

**Interfaces, produces:**

```ts
export type TeamId = string;                  // "ANA"
export type Outcome = "H" | "HO" | "HS" | "A" | "AO" | "AS"; // home/away win: regulation, overtime, shootout
export interface Game { id: string; date: string; home: TeamId; away: TeamId;
  outcome?: Outcome; homeGoals?: number; awayGoals?: number }  // date = YYYY-MM-DD, eastern US
export interface Rec { gp: number; w: number; l: number; otl: number; pts: number;
  rw: number; row: number; gf: number; ga: number }
export function records(teams: TeamId[], games: Game[]): Map<TeamId, Rec>
```

- [ ] Write tests: `H` gives home 2 pts, 1 rw, 1 row and away 0 pts; `HO` gives home 2 pts, 0 rw, 1 row and away 1 pt, 1 otl; `AS` gives away 2 pts, 0 rw, 0 row and home 1 pt; a 3-2 shootout win counts as gf 3, ga 2; a game with no outcome changes nothing.
- [ ] Run `npx vitest run tests/engine/record.test.ts`. Expect FAIL, module not found.
- [ ] Implement `records`.
- [ ] Re-run. Expect PASS. Commit "Add project and team records".

### Task 2: NHL tiebreakers and who gets in

**Files:** Create `src/engine/rules/nhl.ts`; Test `tests/engine/nhl.test.ts`

**Interfaces, produces:**

```ts
export interface NhlRules { season: string; conferences: Record<string, Record<string, TeamId[]>> } // conf -> division -> teams
export interface Finish { in: boolean; spot: "D1"|"D2"|"D3"|"WC1"|"WC2"|"OUT"; confRank: number; undecided: boolean }
export function headToHead(tied: TeamId[], games: Game[]): Map<TeamId, number>  // two teams: points; three+: share of available points
export function rank(teams: TeamId[], recs: Map<TeamId, Rec>, games: Game[]): { order: TeamId[]; undecided: Set<TeamId> }
export function finish(rules: NhlRules, recs: Map<TeamId, Rec>, games: Game[]): Map<TeamId, Finish>
export const NHL_RULES: Record<string, NhlRules>   // "2022-23" .. "2026-27"
```

Order: points percentage (this covers fewer games played), rw, row, w, head-to-head, goal difference, goals for. Teams still level after a step go on to the next step as a smaller group; they do not go back to the first. Head-to-head is worked out within the group that reaches it. `undecided` holds teams level after goals for.

- [ ] Write tests, one per step, each with two teams level on everything earlier. Add:
  - Odd-game rule: X hosted Y twice, Y hosted X once; the earliest game in X's city is ignored.
  - Three tied teams with unequal meetings use share of available points.
  - A 98-point team misses while a 96-point division third gets in.
  - Two teams level through goals for are both `undecided`.
- [ ] Run and see them fail. Implement. Run and see them pass.
- [ ] Commit "Add NHL tiebreakers and qualification".

### Task 3: Strength and simulation

**Files:** Create `src/engine/rng.ts`, `src/engine/strength.ts`, `src/engine/simulate.ts`; Tests to match

**Interfaces, produces:**

```ts
export function rng(seed: number): () => number      // [0,1), same in Node and browsers
export interface Params { homeEdge: number; scale: number; shrinkGames: number; otRate: number; soShare: number }
export function chances(mode: "strength" | "coin", recs: Map<TeamId, Rec>, p: Params): (g: Game) => Record<Outcome, number>
export interface Swing { gameId: string; root: TeamId; ifWin: number; ifLose: number }
export interface SimResult { playoffs: Map<TeamId, number>; spots: Map<TeamId, Record<Finish["spot"], number>>;
  bestRecord: Map<TeamId, number>; byPoints: Map<TeamId, Map<number, { n: number; in: number }>>; swings: Map<TeamId, Swing[]> }
export function simulate(o: { rules: NhlRules; games: Game[]; mode: "strength" | "coin"; params: Params;
  runs: number; seed: number; swingDate?: string }): SimResult
```

- `strength`: rating = goal difference per game × gp / (gp + shrinkGames); home win chance = logistic(scale × rating gap + homeEdge). `coin`: 50/50, no home edge, same otRate and soShare.
- Swings come from the same runs, splitting them by each `swingDate` result. Drop any swing under twice its standard error or under 0.5 points. Sort largest first.
- Inner loop uses typed arrays and integer keys. Ties left after head-to-head are split at random; that is rare and only affects odds.

- [ ] Write tests:
  - Same seed gives identical output.
  - Before any game, `coin` gives every team 48% to 52% with a balanced 32-team schedule.
  - Before any game, `strength` equals `coin` within 2 points, apart from home edge.
  - Playoff odds sum to 16 across teams.
  - With one game left deciding one spot, a coin flip gives 50% ± 1, `ifWin` 1 and `ifLose` 0.
  - 10,000 runs from mid-season finish in under 1.5 s in Node.
- [ ] Fail, implement, pass, commit "Add season simulation".

### Task 4: Proving clinched and eliminated

**Files:** Create `src/engine/proof.ts`; Test `tests/engine/proof.test.ts`

**Interfaces, produces:**

```ts
export type Status = "clinched" | "eliminated" | "open";
export function playoffStatus(rules: NhlRules, games: Game[], team: TeamId): Status
export function divisionStatus(rules: NhlRules, games: Game[], team: TeamId): Status
```

Method (points first, so it is always safe, sometimes a day later than the league):

- *Clinched* means no result set makes the team miss. The team loses everything left in regulation. A team misses only if one of these groups finishes ahead: 3 division rivals + 5 from the other division; 4 + 4; or 5 division rivals. For each group, ask whether all can reach the team's points at once. A game between two group teams is worth 3 (2 + 1), so each gets 1 and one extra point is assigned: a small bipartite flow. A game against an outsider gives 2. A rival needs one more point if its regulation wins plus games left can't match the team's.
- *Eliminated* mirrors it. The team wins everything in regulation. Let one group finish ahead freely: 2 division rivals + all 8 others; 3 + 4; or 4 + 3. Everyone else must stay at or below the team's total. Each game between capped teams gives 2 to someone: the same flow, with caps. If no group works, it is out.
- When every game is played, use `finish` instead.

- [ ] Write tests:
  - Two rivals who play each other can't both take the last points: clinched, though each could alone.
  - Level on points but behind on unreachable regulation wins: clinched.
  - Anything resting on goal difference: `open`.
  - **Exhaustive check:** 300 random late-season states of an 8-team, two-division league with at most 7 games left, compared with trying every result. It must never say clinched or eliminated when that is false. (Pass group sizes in as a parameter so the small league can be tested.)
- [ ] Fail, implement, pass, commit "Prove clinching and elimination".

### Task 5: Match four real seasons

**Files:** Create `src/data/nhlApi.ts`, `scripts/fetch-past.ts`, `tests/fixtures/past/<season>.json`; Test `tests/engine/history.test.ts`

**Needs:** access to `api-web.nhle.com`.

**Interfaces, produces:**

```ts
export function parseNhlSchedule(json: unknown): Game[]
export async function fetchNhlSeason(season: string): Promise<Game[]>
export interface Published { team: TeamId; pts: number; w: number; l: number; otl: number; rw: number; row: number; gf: number; ga: number; confRank: number; clinch?: string }
export async function fetchNhlStandings(date: string): Promise<Published[]>
```

Schedule: `/v1/schedule/{date}`, following `nextStartDate` from `regularSeasonStartDate` to `regularSeasonEndDate`; keep `gameType` 2; `gameOutcome.lastPeriodType` REG/OT/SO sets the outcome; finished means `gameState` OFF or FINAL. Standings: `/v1/standings/{date}` using the season's last day. A later date can return an empty list, which is an error, not an empty league.

- [ ] Save 2022-23 to 2025-26 as fixtures.
- [ ] Test: records match published ones exactly for every team; conference order matches; the 16 playoff teams match.
- [ ] Test: for each of the last 30 days of each season, `playoffStatus` never contradicts who really made it, and is never earlier than the league's own `clinch` mark.
- [ ] Write `scripts/fit.ts`: choose `Params` by lowest log loss on 2022-23 to 2024-25, then check on 2025-26. Teams given 60% to 80% should make it 60% to 80% of the time overall. Save the result in `src/engine/params.ts`.
- [ ] Commit "Verify rules and odds against past seasons".

### Task 6: ESPN feed

**Files:** Create `src/data/espn.ts`; Test `tests/data/espn.test.ts`, fixtures from real responses

**Interfaces, produces:**

```ts
export function parseEspnDay(json: unknown): Game[]
export async function fetchEspnSeason(from: string, to: string, known: Game[]): Promise<Game[]>
export async function fetchEspnStandings(): Promise<Published[]>
```

URL: `https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=YYYYMMDD`, one day at a time (a date range failed when tried). Standings: `https://site.api.espn.com/apis/v2/sports/hockey/nhl/standings`. Keep `season.type` 2. `status.type.completed` marks finished; `detail` "Final", "Final/OT", "Final/SO" sets the outcome. Read only the fields named here. After the first run, fetch only days with unfinished or recent games, one request at a time with a short pause.

- [ ] Find a real shootout game and confirm its `detail` before relying on "Final/SO". If it differs, use what is there.
- [ ] Tests: regulation, overtime and shootout fixtures; preseason ignored; a 02:00Z start belongs to the previous eastern date; a postponed game later played counts once, on its new date; an unknown `detail` on a finished game throws and names the game; ESPN abbreviations that differ from the NHL's map to the NHL's.
- [ ] Fail, implement, pass, commit "Read NHL scores from ESPN".

### Task 7: Check the data before trusting it

**Files:** Create `src/data/season.ts`; Test `tests/data/season.test.ts`

**Interfaces, produces:**

```ts
export type Check = { ok: true; source: "espn" | "nhl"; games: Game[] } | { ok: false; problems: string[] }
export function reconcile(espn: Game[] | null, nhl: Game[] | null, published: Published[]): Check
```

Rebuild records from ESPN's games and compare points, rw, row and goals with the NHL's published standings (ESPN's if the NHL's are unavailable). If ESPN fails, try the NHL's games. If neither matches, return the problems. Also require every team to have the same number of scheduled games.

- [ ] Tests: agreement; one wrong score falls back to the NHL; both wrong returns problems naming the teams; ESPN down uses the NHL; a game in progress is treated as unplayed; NHL down and ESPN self-consistent is accepted.
- [ ] Fail, implement, pass, commit "Reconcile sources".

### Task 8: The update job

**Files:** Create `src/job/update.ts`, `src/job/files.ts`; Test `tests/job/update.test.ts`

**Interfaces, produces:** `npm run update -- --season 2026-27 [--rebuild]`, writing:

```ts
// season.json: { season, games: Game[] }
// odds.json:   { teams: TeamId[]; days: { date: string; strength: number[]; coin: number[]; status: Status[] }[] }
// today.json:  { date; modes: Record<"strength"|"coin", { spots; bestRecord; byPoints; swings }>; scenarios; finishes }
// status.json: { updatedAt: string; source: "espn"|"nhl"; problem?: string }
```

Days with no saved odds are filled by replaying the season to that date, so the first run builds the whole graph. A past day is recalculated only if a result from that day or before changed. On a failed check, change only `status.json` and exit with an error, so GitHub emails the owner. `scenarios` and `finishes` are `null` until Tasks 11 and 13. Files are written to a temporary name, then renamed.

- [ ] Tests with fixtures: first run creates one entry per day from opening day; second run with no new games changes only `updatedAt`; a failed check leaves the other three files untouched; a corrected old score rebuilds from that day on.
- [ ] Run for real. Expect odds from September 29, 2026 to yesterday, all starting near 50%. Commit "Add update job".

### Task 9: The graph

**Files:** Create `src/site/colors.ts`, `src/site/Graph.tsx`, `src/site/format.ts`; Tests to match

**Interfaces, produces:**

```ts
export const COLORS: Record<TeamId, { ground: string; text: "#fff" | "#000"; line: string; edge?: string }>
export function odds(p: number, s: Status): string   // "100%", "0%", ">99.9%", "<0.1%", "41%"
export function Graph(p: { teams: TeamId[]; days: { date: string; odds: number[] }[]; follow: TeamId; day: number; onDay(i: number): void }): JSX.Element
```

Port the rink, dragging, slider and "Play season" from the mockup. Use teams' real colors. Boston, Pittsburgh, Nashville and Vegas: gold ground, black text, gold line with black edge.

- [ ] Tests: text on every ground has contrast of at least 4.5; every line or its edge has at least 3 against white; `odds` never returns "100%" or "0%" unless the status is proven; arrow keys move the day.
- [ ] Fail, implement, pass, commit "Add season graph".

### Task 10: The page

**Files:** Create `index.html`, `src/site/main.tsx`, `src/site/App.tsx`, `src/site/store.ts`, `src/site/styles.css`, `src/site/Standings.tsx`, `src/site/RootFor.tsx`, `src/site/TeamDetail.tsx`; Test `tests/site/page.spec.ts` (Playwright)

Order on the page: league row, followed team and odds, change since yesterday and the result behind it, graph, root for tonight, chance of each spot, points table, games left ranked by effect, standings. Favorites appear as chips under the team name; the first is shown on opening. A switch changes every number between team strength and coin flip. Other leagues are shown as "coming" with no link.

- "Games left ranked by effect" uses tonight's swings plus a second `simulate` pass over the followed team's own remaining games in the browser worker.
- Points table: "Finish with X points, get in Y% of the time", hiding rows seen in fewer than 200 runs.

- [ ] Playwright tests at 360px and 1200px: no sideways scrolling; first visit shows the team picker; choosing a team survives reload; `localStorage` blocked still works; a stale `status.json` shows "Scores last updated ..." with the reason; no request leaves the site's own address except fonts, and fonts are bundled so there are none.
- [ ] Fail, implement, pass. Send screenshots for approval. Commit "Add NHL page".

### Task 11: Clinching and elimination scenarios

**Files:** Create `src/engine/scenarios.ts`, `src/site/Scenarios.tsx`; Modify `src/job/update.ts`; Test `tests/engine/scenarios.test.ts`

**Interfaces, produces:**

```ts
export interface Condition { gameId: string; team: TeamId; needs: "win" | "regWin" | "point" | "lose" | "regLose" }
export interface Scenarios { clinch: Condition[][]; eliminate: Condition[][]; magic: number | null }
export function scenarios(rules: NhlRules, games: Game[], date: string, team: TeamId): Scenarios
```

First test the best possible night; if that doesn't clinch, stop. Otherwise try sets of one to four conditions, smallest first, dropping any set that contains a working one. Games not mentioned stay free, so each set is proven whatever else happens. `magic` is the number of points, gained by the team or lost by its nearest chaser, that guarantees a place; `null` when it isn't meaningful yet.

- [ ] Tests: win clinches; "point + rival regulation loss" clinches but neither alone; no minimal set contains another; nothing possible returns empty lists; every returned set passes `playoffStatus` in all completions of a small league.
- [ ] Page copy: "Clinches with a win" / "a point and a Calgary loss in regulation" / "Can't clinch tonight."
- [ ] Fail, implement, pass, commit "Add clinching scenarios".

### Task 12: What if

**Files:** Create `src/site/worker.ts`, `src/site/WhatIf.tsx`, `src/site/picks.ts`; Tests `tests/site/picks.test.ts`, `tests/site/whatif.spec.ts`

**Interfaces, produces:**

```ts
export type Pick = { gameId: string; outcome: "H" | "HO" | "A" | "AO" };
export function encodePicks(team: TeamId, picks: Pick[]): string      // "?team=ANA&picks=401892990H.401892991AO"
export function decodePicks(q: string, games: Game[]): { team?: TeamId; picks: Pick[]; replaced: string[]; ignored: number }
```

The worker runs `simulate` with 10,000 runs and the job's own params. Show the original odds beside the new ones for the whole conference. Picks are cleared one at a time or all at once.

- [ ] Tests: round trip; a pick on a finished game goes to `replaced` and the real result is used; nonsense in the link is ignored without an error; no picks gives odds within 1.5 points of the published ones; under 3 seconds with Playwright's 4× slower CPU.
- [ ] Copy for played games: "2 of these games have been played. Real results are used."
- [ ] Fail, implement, pass, commit "Add what if".

### Task 13: Every possible finish

**Files:** Create `src/engine/finishes.ts`, `src/site/Finishes.tsx`; Modify `src/job/update.ts`; Test `tests/engine/finishes.test.ts`

**Interfaces, produces:**

```ts
export interface Finishes { conference: string; gamesThatMatter: number; unlocked: boolean; total?: number;
  teams?: Record<TeamId, { in: number; out: number; margin: number; shortestIn: Condition[][]; shortestOut: Condition[][] }> }
export function finishes(rules: NhlRules, games: Game[], conference: string, limit?: number): Finishes  // limit defaults to 1_000_000
```

Drop a game only if both teams' possible point ranges miss the range of every team still `open`. Count four outcomes per game (H, HO, AO, A); split shootouts into six only if total regulation-plus-overtime wins could decide a tie. A finish that reaches goal difference counts as `margin`, with the margin needed where only one game decides it.

- [ ] Tests: totals add up; matches a plain try-everything run on small leagues, with and without dropped games; 1,000,001 combinations stays locked; on the last days of 2025-26, the real finish is among those listed; full run under 60 seconds.
- [ ] Page: counts, shortest ways in, tap to open a group. Locked copy: "18 games still matter. Unlocks around 10." Fixed line: "A share of finishes isn't a probability. Some are far likelier than others." Show the real odds beside it.
- [ ] Fail, implement, pass, commit "List every possible finish".

### Task 14: Go live

**Files:** Create `.github/workflows/update.yml`, `README.md`

**Needs:** the owner's GitHub account and a yes before anything is made public.

- Runs at 07:30 and 13:00 UTC (11:30 pm and 5:00 am Pacific in winter), on request, and on code changes. Steps: tests, update, commit data, build, deploy to Pages. Only one run at a time.
- README: what it is, how to run it, how to add a league, where the data comes from.

- [ ] Run once by hand. Confirm the link opens on a phone, the update time is right, and the page is marked `noindex`.
- [ ] Break the feed address on a branch and confirm the site keeps its last good data and the run reports failure.
- [ ] Watch two scheduled runs succeed. Commit "Schedule updates and deploy".

---

## Progress and rulings

- Tasks 1 to 10 done on branch `nhl`.
- Ruling: level teams are ordered by points, then fewer games played (the NHL's wording), not points percentage. Otherwise midseason standings would differ from the league's.
- Ruling: `Finish` gained `spotUndecided`, and `undecided` is set only when an unbroken tie changes who gets in.
- Ruling: the exhaustive proof test uses 320 leagues, mostly 1 to 5 games left and ten with 7, to keep the suite quick.
- Ruling: in simulations, ties past head-to-head use goals so far, then a random pick. Affects odds only, never "clinched".
- Ruling: a team that pulls its goalie in overtime and loses forfeits its point (Minnesota, March 30, 2024). Games carry `lostPoint`; `season.ts` spots it when the published standings are one point and one overtime loss lower.
- Ruling: game ids are "WSH-TOR-1" (first visit), the same from either feed, so "what if" links survive a source change.
- Ruling: each simulated season draws every team's true strength around its rating. This fixed overconfident odds in the 60% to 80% range.
- Ruling: swings need three standard errors, not two, and a team from the conference.
- Ruling: "Biggest games left" comes from the job's own 50,000 runs, not a second run in the browser. More accurate, no wait.
- Ruling: past days use 10,000 runs per mode, today 50,000.
- Checked: ESPN's shootout label is "Final/SO". Records, order and playoff teams match the league for 2022-23 to 2025-26.
- Tasks 11 to 13 done. Next: Task 14 (needs the owner's GitHub).
- Ruling: a condition is always "X beats Y", "X beats Y in regulation" or "X gets at least a point against Y". No "loses" forms.
- Ruling: once every finish can be listed, clinching scenarios use that list and are exact. Before then they are proven, and can lag the league by a few days.
- Ruling: the limit is 4^10 (1,048,576) so ten NHL games fit. Four results per game; overtime and shootout wins are told apart only where a tie depends on it.
- Ruling: finishes that reach goals are counted as "come down to goals or a shootout". The margin needed isn't shown yet (the spec asks for it).
- Ruling: tapping a team in "Every possible finish" shows its shortest routes, not all the individual finishes.

## Independent review (December 23, 2026)

No false clinching or elimination call in 567,600 brute-forced endings. Fixed, each with a test that failed first: postponed or missing games froze the site; an old game without a result stopped its clock; a picked overtime win could decide a tie that a shootout wouldn't; the page broke between seasons. Also fixed: forfeited points moving between games, picks changing team ratings, settled teams shown as open, half-finished nights, error wording, and links that lost their odds mode or season.

- Ruling: a game without a usable date is held on the season's last day and marked `tbd`. A game that is never replayed leaves its race open; the season would need a rule for uneven schedules.
- Ruling: the job and site change seasons on September 15, once that season's rules exist.
- Deferred: standings are sorted by odds, not the league's order (the spec says league's order). The goal margin needed isn't shown. When three teams tie and one separates, head-to-head does not restart for the other two; the league's wording hasn't been checked. A rescheduled game can swap the "-1" and "-2" in a shared link.
