import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { LEAGUES, type LeagueId } from "../engine/league.ts";
import { asOf } from "../engine/record.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { TEAMS, city, useLooks } from "./colors.ts";
import { change, longDate, odds, shortDate } from "./format.ts";
import { Graph } from "./Graph.tsx";
import { RootFor } from "./RootFor.tsx";
import { Standings } from "./Standings.tsx";
import { BigGames, Points, Spots } from "./TeamDetail.tsx";
import { Scenarios } from "./Scenarios.tsx";
import { Finishes } from "./Finishes.tsx";
import { WhatIf } from "./WhatIf.tsx";
import { decodePicks } from "./picks.ts";
import { favorites, load, rememberLeague, saveFavorites, whichLeague, type Data } from "./store.ts";

const byCity = (a: TeamId, b: TeamId) => city(a).localeCompare(city(b));

function LeagueLinks({ league }: { league: LeagueId }) {
  return <>{Object.values(LEAGUES).map(l => l.id === league ? <span class="on" key={l.id} aria-current="page">{l.name}</span> : <a key={l.id} href={`?league=${l.id}`}>{l.name}</a>)}</>;
}

function Picker({ league, onPick }: { league: LeagueId; onPick(t: TeamId): void }) {
  return <main class="picker w"><nav class="top" aria-label="Leagues"><LeagueLinks league={league} /></nav><h1>Who do you follow?</h1><p>Pick a team. You can add more later.</p>
    <div class="grid">{Object.keys(TEAMS).sort(byCity).map(t => <button key={t} style={{ background: TEAMS[t].ground, color: TEAMS[t].text }} onClick={() => onPick(t)}>{city(t)}</button>)}</div></main>;
}

/** The followed team's latest result on or before a day, and what it did to the odds. */
function lastResult(games: Game[], days: { date: string; odds: number }[], day: number, team: TeamId, start: string): string {
  const upto = days[day].date, g = games.findLast(g => g.date <= upto && g.outcome && (g.home === team || g.away === team));
  if (!g) return games.some(x => x.outcome && x.date <= upto) ? `${city(team)} hasn't played yet.` : start;
  const op = city(g.home === team ? g.away : g.home);
  const won = (g.outcome![0] === "H") === (g.home === team), how = { O: " in overtime", S: " in a shootout" }[g.outcome![1]] ?? "", k = days.findIndex(d => d.date === g.date);
  const d = days[k].odds - days[k - 1].odds, moved = Math.abs(d) < 0.0005 ? "Odds didn't move." : `Odds went ${change(d)} points.`;
  return `${shortDate(g.date)}: ${g.outcome === "D" ? "drew with" : won ? "beat" : "lost to"} ${op} ${g.home === team ? "at home" : "away"}${how}${g.playIn ? " in the play-in" : ""}. ${moved}`;
}

/** City and odds share one line. If they can't fit at full size, both shrink by the same amount. */
function Headline({ team, shown, widest, onTeam, children }: { team: TeamId; shown: string; widest: string; onTeam(t: TeamId): void; children: ComponentChildren }) {
  const row = useRef<HTMLDivElement>(null), name = useRef<HTMLHeadingElement>(null), ghost = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = row.current!;
    const fit = () => { el.style.setProperty("--fit", "1"); el.style.setProperty("--fit", String(Math.min(1, (el.clientWidth - 16) / (name.current!.scrollWidth + ghost.current!.offsetWidth)))); };
    fit(); document.fonts?.ready.then(fit);
    const o = new ResizeObserver(fit); o.observe(el);
    return () => o.disconnect();
  }, [team, widest]);
  return <div class="line" ref={row}>
    <label class="pick"><h1 ref={name}>{city(team)}</h1><select aria-label="Choose a team" value={team} onChange={e => onTeam(e.currentTarget.value)}>{children}</select></label>
    <div class="big" id="odds" aria-live="polite">{shown}</div><span class="big ghost" ref={ghost} aria-hidden="true">{widest}</span>
  </div>;
}

function Page({ data: { league, season, odds: file, today, status } }: { data: Data }) {
  const [favs, setFavs] = useState(() => favorites(league, file.teams)), link = useMemo(() => decodePicks(location.search, season.games, { league, season: season.season }), []), [team, setTeam] = useState<TeamId | null>(link.team ?? favs[0] ?? null), [mode, setMode] = useState<Mode>(link.mode ?? "strength");
  const last = file.days.length - 1, [day, setDay] = useState(last);
  const keep = (f: TeamId[]) => { setFavs(f); saveFavorites(league, f); }, { draws, name, unit } = LEAGUES[league], book = useMemo(() => LEAGUES[league].open(season.season, season.deductions), []);
  const conf = useMemo(() => Object.entries(book.conferences).find(([, c]) => team && c.includes(team)), [team]);
  const teams = conf?.[1] ?? [], games = useMemo(() => new Map(season.games.map(g => [g.id, g])), [season]);
  const days = useMemo(() => { const ix = teams.map(t => file.teams.indexOf(t)); return file.days.map(d => ({ date: d.date, odds: ix.map(i => d[mode][i]) })); }, [conf, mode]);
  const recs = useMemo(() => book.records(season.games.filter(g => g.date <= file.days[day].date)), [day]);
  const table = useMemo(() => conf ? book.table(asOf(season.games, file.days[day].date), conf[0]) : [], [day, conf]);
  const total = useMemo(() => Math.round((Date.parse(season.games.at(-1)!.date) - Date.parse(file.days[0].date)) / 864e5), [season]);
  const look = team ? TEAMS[team] : null;
  useEffect(() => { const s = document.documentElement.style; if (look) { s.setProperty("--team", look.ground); s.setProperty("--on", look.text); s.setProperty("--kick", look.edge && !["UTA", "MIN", "NYC", "SKC", "MEM"].includes(team!) ? "#10131a" : "#ffc72c"); document.title = `${look.city} playoff odds`; } }, [team]);
  if (!team || !look) return <Picker league={league} onPick={t => { keep([t]); setTeam(t); }} />;

  const me = teams.indexOf(team), at = (k: number) => file.days[k].status[file.teams.indexOf(team)], p = days[day].odds[me], now = today.modes[mode][team], isNow = day === last, starred = favs.includes(team);
  const widest = days.map((d, k) => odds(d.odds[me], at(k))).reduce((a, b) => b.length > a.length ? b : a); // sized once, so the text holds steady while the season plays
  const nextDay = today.next && today.next > today.through ? longDate(today.next) : "Date not set";
  const pick = (t: TeamId) => { setTeam(t); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  // The play-in's games are only listed once the regular season is over.
  const waiting = !today.next && file.days[last].playIn !== undefined && file.days[last].status.includes("open"), over = !today.next && !waiting, upcoming = LEAGUES[league].upcoming(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  const wrap = over && isNow ? `The ${season.season} regular season is over. ${at(last) === "clinched" ? `${look.city} made the playoffs.` : at(last) === "eliminated" ? `${look.city} missed the playoffs.` : ""}${upcoming ? ` The ${upcoming.season} season arrives here ${longDate(upcoming.from)}.` : ""}` : null;
  const row = file.teams.indexOf(team), some = file.days[day].playIn, leastNow = some?.status[row], played = season.games.every(g => g.playIn || g.outcome);
  // By the last regular day every place is known, so later days describe how the team finished, not what it had clinched.
  const done = played && file.days[day].date >= season.games.reduce((d, g) => !g.playIn && g.date > d ? g.date : d, "");
  const least = !some ? null
    : done ? (now.spots.DIRECT === 1 ? "Finished in the top six" : at(day) === "clinched" ? "Got in through the play-in" : at(day) === "open" ? "In the play-in" : leastNow === "clinched" ? "Lost in the play-in" : "Finished outside the top ten")
    : at(day) === "clinched" ? "Clinched a top-six place" : at(day) === "eliminated" ? "Can't reach the play-in" : leastNow === "clinched" ? "Clinched at least the play-in" : `${odds(some[mode][row])} to reach at least the play-in`;
  const late = over ? null : status.problem ? "The latest scores couldn't be confirmed, so these are the last good numbers." : Date.now() - Date.parse(status.updatedAt) > 36 * 36e5 ? "The scheduled update is running late." : null;
  return <>
    <header class="arena"><div class="w">
      <nav class="top" aria-label="Leagues"><b>Playoff odds</b><LeagueLinks league={league} /></nav>
      {late && <p class="late" role="status">Scores last updated {new Date(status.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. {late}</p>}
      <div class="head">
        <Headline team={team} shown={odds(p, at(day))} widest={widest} onTeam={setTeam}>{Object.entries(book.conferences).map(([c, d]) => <optgroup label={c} key={c}>{[...d].sort(byCity).map(t => <option value={t} key={t}>{city(t)}</option>)}</optgroup>)}</Headline>
        {least !== null && <p id="least">{least}</p>}
        <p id="say">{wrap ?? (waiting && isNow ? "The regular season is over. The play-in decides the last two places in each conference." : null) ?? lastResult(season.games, days.map(d => ({ date: d.date, odds: d.odds[me] })), day, team, league === "nba" ? `The season starts ${longDate(season.games[0].date)}, and every team is level: 8 places for the ${teams.length} teams in the ${conf![0]}.` : draws ? `The season starts ${longDate(season.games[0].date)}, and every team is level: ${book.places} places for the ${teams.length} teams in the ${conf![0]}.` : "The season is about to start, and every team is level: 16 places for 32 teams.")}</p>
      </div>
      <div class="chips"><button aria-pressed={starred} onClick={() => keep(starred ? favs.filter(f => f !== team) : [...favs, team])}>{starred ? "★ Following" : "☆ Follow"}</button>{favs.filter(f => f !== team).map(f => <button key={f} onClick={() => setTeam(f)}>{city(f)}</button>)}</div>
      <Graph league={league} teams={teams} days={days} total={total} follow={team} day={day} onDay={setDay} />
      <fieldset class="modes"><legend>Odds based on</legend>{([["strength", "Team strength"], ["coin", "Coin flips"]] as const).map(([m, n]) => <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />{n}</label>)}</fieldset>
    </div></header>
    {isNow && today.next && <nav class="w jump" aria-label="On this page">{at(last) === "open" && <a href="#root-for">Root for</a>}<a href="#clinching">Clinching</a><a href="#standings">Standings</a><a href="#what-if">What if</a></nav>}
    <main class="w low">
      {!isNow && <p class="back">You're looking at {longDate(file.days[day].date)}. <button onClick={() => setDay(last)}>{over ? "Back to the final day" : "Back to today"}</button></p>}
      {isNow && today.next && at(last) === "open" && <section id="root-for"><h2>Root for</h2><p class="sub">{nextDay}. The mark shows {look.city}'s odds now.</p><RootFor team={team} now={now} games={games} night={today.scenarios[team]} /></section>}
      {isNow && today.next && <section id="clinching"><h2>Clinching</h2><p class="sub">What {nextDay === "Date not set" ? "the games left" : nextDay} could settle.</p><Scenarios team={team} status={at(last)} least={file.days[last].playIn?.status[row]} now={today.scenarios[team]} games={games} /></section>}
      <section id="standings"><h2>{conf![0]}</h2><p class="sub">{league === "nba" ? "The top six go straight in. Seventh to tenth meet in the play-in for the last two places." : draws ? `The top ${book.places} get in.` : "Top three in each division, plus two wild cards."} Tap a team to follow it.</p><Standings follow={team} onPick={pick} groups={table} draws={draws} wins={unit === "wins"} lines={teams.map((t, i) => ({ team: t, rec: recs.get(t)!, p: days[day].odds[i], status: file.days[day].status[file.teams.indexOf(t)] }))} /></section>
      {isNow && today.next && <>
        <section><h2>Every possible finish</h2><Finishes name={conf![0]} follow={team} data={today.finishes[conf![0]]} now={today.modes[mode]} games={games} draws={draws} playIn={played && file.days[last].playIn !== undefined} gaps={draws ? new Map(teams.map(t => [t, recs.get(t)!.gf - recs.get(t)!.ga])) : undefined} /></section>
        <section><h2>Where they finish</h2><p class="sub">Chance of each spot.</p><Spots now={now} status={at(last)} league={league} places={book.places} played={played} locked={today.scenarios[team]?.playIn?.locked} /></section>
        {!played && <section><h2>{unit === "wins" ? "Wins it takes" : "Points it takes"}</h2><p class="sub">Finish with this many, get in this often.</p><Points now={now} unit={unit} /></section>}
        <section><h2>Biggest games left</h2><p class="sub">The {look.city} games that move the odds most.</p><BigGames team={team} now={now} games={games} waiting={played && at(last) === "open"} /></section>
      </>}
    </main>
    {isNow && today.next && <WhatIf league={league} season={season} teams={teams} team={team} mode={mode} base={today.modes[mode]} settled={Object.fromEntries(teams.map(t => [t, file.days[last].status[file.teams.indexOf(t)]]))} link={link} />}
    <footer class="w"><p>Each day's odds come from playing out the rest of the season {isNow ? "50,000" : "10,000 or more"} times. {mode === "strength" ? (draws ? "Teams that score more and concede less so far win more often." : `Better teams, by ${unit === "wins" ? "point" : "goal"} difference so far, win more often.`) : draws ? "Every team is treated as equal." : "Every game is a coin flip."}</p><p>{over ? `Final results of the ${season.season} regular season.` : `Scores updated ${new Date(status.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`} Made by fans. Not affiliated with {name === "MLS" ? "MLS or its clubs" : `the ${name} or its teams`}.</p></footer>
  </>;
}

export function App() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(false), league = useMemo(() => { const l = whichLeague(location.search); useLooks(l); rememberLeague(l); return l; }, []);
  const go = () => { setError(false); load(league).then(setData, () => setError(true)); };
  useEffect(go, []);
  if (error) return <main class="picker w"><h1>Scores didn't load</h1><p>Check your connection, then try again.</p><button class="again" onClick={go}>Try again</button></main>;
  return data ? <Page data={data} /> : <main class="picker w" aria-busy="true"><p>Loading the season…</p></main>;
}
