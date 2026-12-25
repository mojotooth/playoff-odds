/** Playing surfaces for the graph, drawn goal to goal from top to bottom. */
interface Size { w: number; /** Height of an odds value, 0 to 1. */ Y(v: number): number }

export function Rink({ w, Y }: Size) {
  const c = w / 2;
  return (
    <g fill="none">
      <path d={`M${c - 46} ${Y(1)}a46 34 0 0 0 92 0zM${c - 46} ${Y(0)}a46 34 0 0 1 92 0z`} fill="#cfe6fa" />
      <circle cx={c} cy={Y(0.5)} r={Math.min(64, w / 7)} stroke="#0b4ea2" stroke-opacity=".28" stroke-width="3" />
      <path d={`M0 ${Y(0.75)}H${w}M0 ${Y(0.25)}H${w}`} stroke="#0b4ea2" stroke-opacity=".28" stroke-width="7" />
      <path d={`M0 ${Y(0.5)}H${w}`} stroke="#d0142c" stroke-opacity=".42" stroke-width="7" stroke-dasharray="16 7" />
      <path d={`M0 ${Y(1)}H${w}M0 ${Y(0)}H${w}`} stroke="#d0142c" stroke-opacity=".6" stroke-width="2" />
    </g>
  );
}

export function Pitch({ w, h, Y }: Size & { h: number }) {
  const c = w / 2, top = Y(1), end = Y(0), mid = Y(0.5), box = Math.min(150, w * 0.29), deep = (end - top) * 0.15, small = box * 0.46, stripe = (end - top) / 10;
  const area = (y: number, s: 1 | -1) => <><path d={`M${c - box} ${y}v${s * deep}h${2 * box}v${-s * deep}`} /><path d={`M${c - small} ${y}v${s * deep * 0.38}h${2 * small}v${-s * deep * 0.38}`} /><path d={`M${c - box * 0.42} ${y + s * deep}a${box * 0.5} ${box * 0.5} 0 0 ${s > 0 ? 0 : 1} ${box * 0.84} 0`} /></>;
  return <g fill="none" stroke="#fff" stroke-width="2.5" stroke-opacity=".9">
    <rect width={w} height={h} fill="#7cc58b" stroke="none" />
    {Array.from({ length: 12 }, (_, i) => i % 2 ? <rect key={i} y={top + (i - 1) * stripe} width={w} height={stripe} fill="#70bb80" stroke="none" /> : null)}
    <path d={`M0 ${top}H${w}M0 ${end}H${w}M0 ${mid}H${w}`} /><circle cx={c} cy={mid} r={Math.min(64, w / 7)} /><circle cx={c} cy={mid} r="3.5" fill="#fff" stroke="none" />
    {area(top, 1)}{area(end, -1)}
  </g>;
}

export function Court({ w, h, Y }: Size & { h: number }) {
  const c = w / 2, top = Y(1), end = Y(0), mid = Y(0.5), long = end - top, key = Math.min(56, w * 0.13), deep = long * 0.2, three = Math.min(165, w * 0.4), ring = key * 0.62, plank = 26;
  const half = (y: number, s: 1 | -1) => <>
    <rect x={c - key} y={s > 0 ? y : y - deep} width={2 * key} height={deep} fill="#c9824a" fill-opacity=".45" />
    <path d={`M${c - ring} ${y + s * deep}a${ring} ${ring} 0 0 ${s > 0 ? 0 : 1} ${2 * ring} 0`} />
    <path d={`M${c - three} ${y}v${s * long * 0.09}A${three} ${long * 0.25} 0 0 ${s > 0 ? 0 : 1} ${c + three} ${y + s * long * 0.09}V${y}`} />
    <path d={`M${c - 15} ${y + s * long * 0.035}h30`} stroke-width="3.5" /><circle cx={c} cy={y + s * (long * 0.035 + 8)} r="6.5" stroke="#d3521d" /></>;
  return <g fill="none" stroke="#fff" stroke-width="2.5">
    <rect width={w} height={h} fill="#ecc998" stroke="none" />
    {Array.from({ length: Math.ceil(w / plank / 2) }, (_, i) => <rect key={i} x={i * plank * 2} width={plank} height={h} fill="#e6bf8a" stroke="none" />)}
    {half(top, 1)}{half(end, -1)}
    <path d={`M0 ${top}H${w}M0 ${end}H${w}M0 ${mid}H${w}`} /><circle cx={c} cy={mid} r={Math.min(56, w / 7)} /><circle cx={c} cy={mid} r={Math.min(18, w / 22)} />
  </g>;
}
