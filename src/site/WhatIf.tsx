import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { LEAGUES, type LeagueId } from "../engine/league.ts";
import type { SeasonFile, TeamToday } from "../job/files.ts";
import type { Status } from "../engine/proof.ts";
import type { Mode } from "../engine/strength.ts";
import type { Game, TeamId } from "../engine/types.ts";
import { city } from "./colors.ts";
import { longDate, odds, shortDate } from "./format.ts";
import { encodePicks, type Link, type Pick } from "./picks.ts";
import type { Answer, Ask } from "./worker.ts";

interface Props { league: LeagueId; season: SeasonFile; teams: TeamId[]; team: TeamId; mode: Mode; base: Record<TeamId, TeamToday>; settled: Record<TeamId, Status>; link: Link }
const DAYS = 3;

export function WhatIf({ league, season, teams, team, mode, base, settled, link }: Props) {
  const [picks, setPicks] = useState<Pick[]>(link.picks), [shown, setShown] = useState(DAYS), [scope, setScope] = useState<"conf" | "team">("conf"), [answer, setAnswer] = useState<Answer | null>(null), [busy, setBusy] = useState(false), [copied, setCopied] = useState<string | null>(null);
  const { draws, overtime } = LEAGUES[league], worker = useRef<Worker | null>(null), ask = useRef(0), box = useRef<HTMLElement>(null);
  useEffect(() => { const w = worker.current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }); w.onmessage = (e: MessageEvent<Answer>) => { if (e.data.id === ask.current) { setAnswer(e.data); setBusy(false); } }; return () => w.terminate(); }, []);
  useEffect(() => {
    setCopied(null); const id = ++ask.current;
    if (!picks.length) { setAnswer(null); setBusy(false); return; }
    setBusy(true); const wait = setTimeout(() => worker.current!.postMessage({ id, league, season: season.season, deductions: season.deductions, games: season.games, picks, mode, teams } satisfies Ask), 120);
    return () => clearTimeout(wait);
  }, [picks, mode, teams[0]]);
  useEffect(() => { if (link.picks.length || link.replaced.length) box.current?.scrollIntoView(); }, []);
  const upcoming = useMemo(() => { const m = new Map<string, Game[]>(); for (const g of season.games) if (!g.outcome && (scope === "team" ? g.home === team || g.away === team : teams.includes(g.home) || teams.includes(g.away))) { const k = g.tbd ? "tbd" : g.date; m.set(k, [...m.get(k) ?? [], g]); } return [...m].sort((a, b) => a[0] < b[0] ? -1 : 1); }, [season, scope, team, teams[0]]);
  const chosen = new Map(picks.map(p => [p.gameId, p.outcome])), set = (gameId: string, outcome?: Pick["outcome"]) => setPicks(p => [...p.filter(x => x.gameId !== gameId), ...(outcome ? [{ gameId, outcome }] : [])]);
  const listed = season.games.flatMap(g => { const o = chosen.get(g.id); return o ? [{ g, o }] : []; }); // in date order, from any team
  const ready = answer && picks.length > 0 && answer.odds[team] !== undefined, was = base[team].playoffs;
  const share = async () => { const url = location.origin + location.pathname + encodePicks(team, picks, mode, { league, season: season.season }); try { await navigator.clipboard.writeText(url); setCopied("Link copied"); } catch { setCopied(url); } };
  const three = (g: Game) => { const o = chosen.get(g.id), names = { H: city(g.home), D: "Draw", A: city(g.away) };
    return <div class="game soccer" key={g.id} role="group" aria-label={`${city(g.home)} at home to ${city(g.away)}`}>{(["H", "D", "A"] as const).map(k => <button class="side" key={k} aria-pressed={o === k} onClick={() => set(g.id, o === k ? undefined : k)}>{names[k]}</button>)}</div>; };
  const row = (g: Game, side: "home" | "away") => { const k = side === "home" ? "H" : "A", o = chosen.get(g.id), on = o?.[0] === k; return <button class="side" aria-pressed={on} onClick={() => set(g.id, on ? undefined : k)}>{city(g[side])}</button>; };
  return <section class="if" id="what-if" ref={box} aria-label="What if"><div class="w">
    <h2>What if</h2><p class="sub">Tap the {draws ? "results" : "winners"} you want and see what it does to the odds.{draws && " The home team is on the left."}</p>
    {link.replaced.length > 0 && <p class="late" role="note">{link.replaced.length} of the games in this link {link.replaced.length === 1 ? "has" : "have"} been played. Real results are used.</p>}
    {link.ignored > 0 && <p class="late" role="note">{link.ignored} {link.ignored === 1 ? "pick" : "picks"} in this link couldn't be used. {link.ignored === 1 ? "It" : "They"} may be from another season.</p>}
    <div class="modes"><label><input type="radio" name="scope" checked={scope === "conf"} onChange={() => { setScope("conf"); setShown(DAYS); }} />All games</label><label><input type="radio" name="scope" checked={scope === "team"} onChange={() => { setScope("team"); setShown(DAYS * 2); }} />Only {city(team)}</label></div>
    <div class="cols"><div>
      {upcoming.slice(0, shown).map(([date, list]) => <div key={date}><h3>{date === "tbd" ? "Date not set" : longDate(date)}</h3>{list.map(g => { if (draws) return three(g); const o = chosen.get(g.id); return <div class={`game${overtime ? "" : " two"}`} key={g.id}>{row(g, "away")}<span>at</span>{row(g, "home")}
        {overtime && <label class={o ? "" : "off"}><input type="checkbox" disabled={!o} checked={o?.length === 2} aria-label={`${city(g.away)} at ${city(g.home)} goes to overtime`} onChange={e => set(g.id, (o![0] + (e.currentTarget.checked ? "O" : "")) as Pick["outcome"])} />OT</label>}</div>; })}</div>)}
      {shown < upcoming.length && <button class="more" onClick={() => setShown(shown + 5)}>Show more days</button>}
    </div>
    <div>{listed.length > 0 && <><h3 id="picks-title">Your picks</h3><ul class="picked" aria-labelledby="picks-title">{listed.map(({ g, o }) => { const home = o[0] === "H", what = o === "D" ? `${city(g.home)} and ${city(g.away)} draw` : `${city(home ? g.home : g.away)} beats ${city(home ? g.away : g.home)}${o.length === 2 ? " in overtime" : ""}`;
        return <li key={g.id}><span>{what}</span><small>{g.tbd ? "Date not set" : shortDate(g.date)}</small><button aria-label={`Remove ${what}`} onClick={() => set(g.id)}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg></button></li>; })}</ul></>}
      <h3>Playoff odds with your picks</h3>{!picks.length ? <p class="sub">No picks yet.</p> : <div class={busy ? "busy" : ""}>{[...teams].sort((a, b) => Number(b === team) - Number(a === team) || (ready ? answer.odds[b] - answer.odds[a] : 0) || base[b].playoffs - base[a].playoffs).map(t => { const p = ready ? answer.odds[t] : null, d = p === null ? 0 : p - base[t].playoffs;
      return <div class={`new${t === team ? " on" : ""}`} key={t}><span>{city(t)}</span><span>{odds(base[t].playoffs, settled[t])}</span><b>{p === null ? "…" : odds(p, answer!.status[t])}</b><em class={Math.abs(d) < 0.012 ? "flat" : ""}>{p === null || Math.abs(d) < 0.012 ? "" : `${d > 0 ? "+" : "−"}${Math.abs(d * 100).toFixed(0)}`}</em></div>; })}</div>}</div></div>
    {picks.length > 0 && <div class="tray" role="region" aria-label="Your picks"><p aria-live="polite"><strong>{city(team)}</strong> {odds(was, settled[team])} to <strong id="then">{ready && !busy ? odds(answer.odds[team], answer.status[team]) : "…"}</strong><small>{picks.length} {picks.length === 1 ? "pick" : "picks"}</small></p><button onClick={share}>{copied === "Link copied" ? copied : "Copy link"}</button><button onClick={() => setPicks([])}>Clear</button>{copied && copied !== "Link copied" && <input readOnly value={copied} aria-label="Link to copy" onFocus={e => e.currentTarget.select()} />}</div>}
  </div></section>;
}
