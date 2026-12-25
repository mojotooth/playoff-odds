# Playoff odds site: design

December 23, 2026. Approved, with ESPN as the main source and the two priorities below added.

Items marked **(my call)** were not discussed. Change any of them.

## What it's for

You and your friends want to obsess over your teams' paths to the playoffs: the odds, the games that move them, and late in the season, exactly what has to happen. It takes its cue from PlayoffStatus and the late Sports Club Stats. It is not for gambling.

**It works if** you can open it on a game night and know within ten seconds who to root for and why.

**It fails if** it ever says "clinched" or "eliminated" and is wrong, or if it needs regular hand-holding to stay up to date.

## Top priorities

1. **It has to be beautiful.** PlayoffStatus and Sports Club Stats were useful but not pretty. Looks are a requirement, not a finishing touch. The look is agreed from a mockup before pages are built.
2. **The season graph is the centerpiece.** Every team's playoff odds, day by day, from opening day to the end. All lines start together and drift to 0 or 100. This is the thing most missed from Sports Club Stats.

## The look (agreed from the mockup)

- The season graph is drawn on the sport's own surface: rink, pitch, court, field. On the rink, 50% is the center red line, 25% and 75% are the blue lines, and 0% and 100% are the goal lines.
- The top of the page takes the color of the team being followed. Colors are matched to each team's real ones, not picked by eye. Dallas is brighter than in the mockup.
- Gold teams (Boston, Pittsburgh, Nashville, Vegas) get true gold with black text. Their graph line is gold with a black edge so it shows on white ice.
- The followed team's line is thick; every other team is thin and gray.
- Mockup source: `mockup/site/index.html`.

## Leagues and order

| Order | League | Target | Why then |
|---|---|---|---|
| 1 | NHL | First | Season under way; league feed has the needed data |
| 2 | MLS | February 19, 2027 | Sprint season starts |
| 3 | NBA | Before the April 11 finish | Needs play-in handling |
| 4 | NFL | Fall 2027 | This season is nearly over; hardest tiebreakers |

Each league goes live on its own. A late one does not hold up the others.

**Not included:** betting lines, live in-game odds, accounts, comments, other leagues, and odds of winning a playoff series or a title **(my call on that last one)**.

## What you see

### Tonight (home page)

Your teams first, then every game that affects them, biggest swing first.

```
VANCOUVER        Playoffs 41.2%   up 3.0 since yesterday

ROOT FOR                         if it happens   if not
Vancouver over Seattle               +5.8         -6.1
Calgary to lose in regulation        +2.1         -1.4
Dallas over Nashville                +0.6         -0.7

CLINCHING TONIGHT
Nobody can clinch or be eliminated tonight.
```

(Numbers are invented.)

- First visit asks you to pick favorite teams. The choice is saved on that device only.
- Swings too small to tell apart from simulation noise are left out.
- Game times show in the viewer's own time zone.

### Season graph (league and team pages)

- Every team's line starts at playoff places divided by teams: NHL 16 of 32 (50%), MLS 2027 8 of 15 per conference (53%), NBA 16 of 30 (53%), NFL 14 of 32 (44%).
- To make that true, team strength starts every team as average, with no preseason ratings **(my call)**. Uneven schedules or divisions can still move the first day slightly.
- Your teams are bold and in color. The rest are thin and quiet until tapped.
- Tap or drag to any date to see that day's odds and the result that moved them.
- A line reaches exactly 0 or 100 only when elimination or clinching is proven.
- Filter by conference or division, and switch between team strength and coin flip.
- Past days are filled in by replaying the season, so it is complete at launch.

### Team page

- Odds of each result the league cares about (table below) and of each seed.
- The season graph with this team in front.
- "Finish with X points, get in Y% of the time."
- Magic number, plus clinching and elimination scenarios.
- Remaining games, ranked by how much they matter.

### What if

- Pick results for any upcoming games and see the odds change.
- The phone or computer does the math, normally in a couple of seconds.
- "Copy link" puts the picks in the web address, so a friend opens the same scenario. If some of those games have since been played, real results replace the picks and the page says so.

### League page

Full standings with everyone's odds, in the league's own order.

### Every possible finish

Unlocks for each race when few enough games still matter.

```
WEST, 2ND WILD CARD         1,024 possible finishes
Vancouver gets in           612
Vancouver misses            388
Comes down to goal diff      24

Shortest ways in
1. Vancouver wins both
2. Vancouver wins one + Calgary loses in regulation
```

- Before it unlocks: "18 games still matter. Unlocks around 10."
- You can tap a group to see the finishes inside it.
- The page states that a share of finishes is not a probability, and shows the real odds beside it.

## Results tracked in each league

| League | Results |
|---|---|
| NHL | Playoffs, division top three, wild card, division title, best record |
| MLS 2027 | Playoffs (top eight per conference), hosting in round one (top four), conference seed, Supporters' Shield |
| MLS 2027-28 on | Playoffs (top 16 of a single table), seed, Supporters' Shield |
| NBA | Top six, play-in, out, seed |
| NFL | Playoffs, division title, wild card, first-round bye, seed |

For the NBA, the big number is the chance of reaching the real bracket: top six, or through the play-in. A small line under it gives the chance of finishing in the top ten, which is at least the play-in. "Clinched" always says which one.

## Rules the math follows

1. **Real tiebreakers, stored per league and per season.** Old seasons keep their old rules.
2. **Two sets of odds.** *Team strength* uses this season's scores, pulled toward average early on. *Coin flip* treats teams as equal and uses normal overtime and draw rates. Team strength is the default. No betting lines feed either one.
3. **"Clinched" and "eliminated" must be proven**, never inferred from a simulation showing 100% or 0%. If the check can't settle a case, the page says "not yet certain." Simulated odds display as ">99.9%" or "<0.1%" until proven.
4. **Margins are never guessed.** Finishes that reach goal or point difference are labelled as such, with the margin needed.
5. **Late-season simulation and full listing must agree** within normal noise whenever both can run.

### Tiebreakers

**NHL:** fewer games played, regulation wins, regulation plus overtime wins, all wins, head-to-head points, goal difference, goals scored. If tied teams met an uneven number of times, the first game in the city with the extra game is dropped from head-to-head. Ties of three or more use the share of available head-to-head points. Shootouts count as one goal.

**MLS:** wins, goal difference, goals scored. The 2027 list isn't published, and MLS's own 2026 pages disagree on what comes next (head-to-head or disciplinary points), so a tie that gets past goals scored is labelled undecided. A draw is its own result, worth one point each, in the odds, the rooting guide, "what if", scenarios and finishes.

**NBA, two teams:** head-to-head, division winner, division record (same division only), conference record, record against postseason-eligible teams in the conference, the same for the other conference, point difference.
**NBA, three or more:** division winner, record among the tied teams, division record (if all share one), conference record, record against postseason-eligible teams in the conference, point difference. Division titles are settled first. Teams still tied after a partial break start over.

**NFL:** separate division and wild-card lists, both including strength of victory and strength of schedule, with separate procedures for three or more teams. Because those two steps depend on other teams' records, games between eliminated teams can matter and must not be skipped without proof.

## How it's built

### Approaches considered

1. **Calculate ahead, play in the browser. Chosen.** A scheduled job publishes finished pages; "what if" runs on the visitor's device. Fast and close to free. Odds update on a schedule.
2. **Everything in the browser.** Simplest hosting, but phones struggle with large scenario lists and there is no odds history.
3. **Full server and database.** Allows live odds and accounts, at a monthly cost and with upkeep. Not chosen because live odds aren't needed.

### Main parts **(my calls)**

- **One rules engine in TypeScript**, shared by the scheduled job and the browser, so "what if" can't disagree with the published odds.
- **GitHub** holds the code, runs the scheduled job and hosts the site. The free setup assumes a public code repository. The site needs no passwords or keys.
- **Results saved as small dated files**, which also provide the history for the charts.
- **Updates** in the early morning and after the last West Coast games.
- **Not listed in search engines.** Anyone with the link can open it.
- **Works at phone size first.**

### Scores

| League | Source | Status |
|---|---|---|
| NHL | ESPN; NHL's own feed as cross-check and backup | Both checked: ESPN separates regulation, overtime and shootout wins in standings and tags overtime games. Its shootout game label still needs confirming |
| NBA | ESPN's scoreboard feed | Checked today: final scores present |
| MLS | ESPN's scoreboard feed | Responds; 2027 schedule not checked |
| NFL | ESPN; nflverse public data as cross-check | ESPN not checked for NFL; nflverse reachable, contents not checked |

These feeds are free, need no key, and come with no promise of staying up. ESPN closed its official developer program in 2014, so its feed is unofficial and its terms should be read before the site is shared widely. The scheduled job fetches a few times a day and saves the results; visitors never contact ESPN. Each source sits behind its own adapter so it can be swapped.

**Safety check on every update:** rebuild the standings from game results and compare them with the published standings. If they differ, keep the last good version, show its time, and flag the problem. This also catches games that don't count, such as the NBA Cup final. (Checked December 25, 2026: ESPN now labels it.)

### Capacity

- **Simulation:** about 50,000 seasons per league per update; about 10,000 for "what if" on a phone. Game swings come from the same run, by comparing seasons where each result happened.
- **Clinching:** a search for any way the team could still miss (or get in), not a listing of every finish.
- **Every possible finish:** unlocks at about one million combinations after removing games proven not to matter. That is 20 games in the NBA, 12 in MLS and 10 in the NHL. The limit can rise if testing shows room.

## How we'll know it's right

1. **Final standings:** replay at least three finished seasons per league and match the official order, including every tiebreak.
2. **Clinch dates:** compare against the dates teams were officially reported as clinched or eliminated. Never earlier than the truth.
3. **Odds:** across past seasons, teams given about 70% should make it about 70% of the time.
4. **Hand-made ties** for every tiebreaker step, including ties of three or more teams.
5. **Speed:** "what if" answers within three seconds on a mid-range phone.

## Left to the builder

Team-strength formula, clinching search method, page framework, file layout, chart library, exact update times, and visual details within the agreed mockup.

## Still open

- The site's name. A placeholder works until you pick one.
- MLS 2027 tiebreakers and the 2027 schedule feed.
