import { useEffect, useRef, useState } from "preact/hooks";
import type { LeagueId } from "../engine/league.ts";
import type { TeamId } from "../engine/types.ts";
import { TEAMS } from "./colors.ts";
import { Court, Pitch, Rink } from "./surfaces.tsx";
import { dayDate, shortDate } from "./format.ts";

interface Props { league: LeagueId; teams: TeamId[]; days: { date: string; odds: number[] }[]; total: number; follow: TeamId; day: number; onDay(i: number): void }
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Tap for one day, hold to keep going. */
function Step({ by, day, last, onDay }: { by: 1 | -1; day: number; last: number; onDay(i: number): void }) {
  const now = useRef(day), timer = useRef(0), ran = useRef(false), end = by > 0 ? day >= last : day <= 0;
  now.current = day;
  const go = () => { const k = now.current + by; if (k < 0 || k > last) return stop(); now.current = k; onDay(k); };
  const stop = () => { clearInterval(timer.current); clearTimeout(timer.current); timer.current = 0; };
  useEffect(() => stop, []);
  return <button class="step" aria-label={by > 0 ? "Next day" : "Previous day"} aria-disabled={end}
    onPointerDown={e => { if (e.button) return; ran.current = false; stop(); timer.current = window.setTimeout(() => { ran.current = true; go(); timer.current = window.setInterval(go, 110); }, 400); }}
    onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={e => e.preventDefault()}
    onClick={() => { stop(); if (!ran.current) go(); ran.current = false; }}>
    <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true"><path d={by > 0 ? "M2 2l10 9-10 9" : "M12 2L2 11l10 9"} fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" /></svg></button>;
}

/** The season on the playing surface: the middle line is 50%, the goal lines are 0 and 100. */
export function Graph({ league, teams, days, total, follow, day, onDay }: Props) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), held = useRef(false), raf = useRef(0), [playing, setPlaying] = useState(false), last = days.length - 1;
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect(); }, []);
  const stop = () => { cancelAnimationFrame(raf.current); setPlaying(false); };
  useEffect(() => stop, []);
  const { w, h } = size, pad = 26, X = (k: number) => 14 + k / total * (w - 76), Y = (v: number) => h - pad - v * (h - 2 * pad), c = w / 2, look = TEAMS[follow];
  const at = (e: PointerEvent) => { stop(); onDay(Math.max(0, Math.min(last, Math.round((e.clientX - box.current!.getBoundingClientRect().left - 14) / (w - 76) * total)))); };
  const play = () => {
    if (playing) return stop();
    if (still()) return onDay(last);
    setPlaying(true); const from = day >= last ? 0 : day, t0 = performance.now(), speed = Math.max(4000, last / 194 * 9000);
    const step = (n: number) => { const k = from + (n - t0) / speed * last; if (k >= last) { onDay(last); return stop(); } onDay(Math.round(k)); raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
  };
  const line = (i: number) => days.map((d, k) => `${k ? "L" : "M"}${X(k).toFixed(1)} ${Y(d.odds[i]).toFixed(1)}`).join("");
  const others = teams.flatMap((t, i) => t === follow ? [] : [i]), me = teams.indexOf(follow), x = X(day), y = Y(days[day].odds[me]), leftSide = x > w * 0.5;
  return <>
    <div class={`rink ${league}`} ref={box} onPointerDown={e => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); if (e.pointerType === "mouse") at(e); }} onPointerMove={e => held.current && at(e)} onPointerUp={e => { if (held.current) at(e); held.current = false; }} onPointerCancel={() => { held.current = false; }}>
      {w > 0 && <svg width={w} height={h} role="img" aria-label={`Playoff odds by day, with ${look.city} highlighted`}>
        {league === "mls" ? <Pitch w={w} h={h} Y={Y} /> : league === "nba" ? <Court w={w} h={h} Y={Y} /> : <Rink w={w} Y={Y} />}
        <clipPath id="past"><rect x="0" y="0" width={x} height={h} /></clipPath>
        <g clip-path="url(#past)" fill="none" stroke-linejoin="round">
          {others.map(i => <path key={i} d={line(i)} stroke="#10131a" stroke-opacity={league === "nhl" ? ".3" : ".5"} stroke-width="1.4" />)}
          <path d={line(me)} stroke="#fff" stroke-width="10" />
          {look.edge && <path d={line(me)} stroke={look.edge} stroke-width="7.5" />}
          <path d={line(me)} stroke={look.line} stroke-width="4.5" />
        </g>
        {others.map(i => <circle key={i} cx={x} cy={Y(days[day].odds[i])} r="3" fill="#10131a" fill-opacity=".55" />)}
        <g class="tick">{[0.75, 0.5, 0.25].map(v => <text x={w - 8} y={Y(v) + 5} text-anchor="end">{v * 100}%</text>)}</g>
        <path d={`M${x} 0V${h}`} stroke="#10131a" stroke-opacity=".35" stroke-width="1.5" />
        <circle cx={x} cy={y} r="9" fill={look.line} stroke={look.edge ?? "#fff"} stroke-width={look.edge ? 2 : 3} />
        <text class="tick" x={x + (leftSide ? -10 : 10)} y={y < h / 2 ? h - 54 : 50} text-anchor={leftSide ? "end" : "start"}>{shortDate(days[day].date)}</text>
      </svg>}
    </div>
    <div class="days"><Step by={-1} day={day} last={last} onDay={k => { stop(); onDay(k); }} /><b aria-live="polite">{dayDate(days[day].date)}</b><Step by={1} day={day} last={last} onDay={k => { stop(); onDay(k); }} /></div>
    <div class="bar"><button onClick={play}>{playing ? "Pause" : "Play season"}</button>
      <input type="range" min="0" max={last} value={day} aria-label="Day of the season" aria-valuetext={shortDate(days[day].date)} onInput={e => { stop(); onDay(Number(e.currentTarget.value)); }} /></div>
  </>;
}
