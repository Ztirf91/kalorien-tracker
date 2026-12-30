import { useEffect, useRef, useState } from 'react';
import { dayKey, parseDay, shortDate } from '../lib/dates';
import { n0, n1 } from '../lib/format';
import type { Weight } from '../lib/nutrition';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}
export function niceStep(max: number, ticks = 3) {
  const raw = max / ticks, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
}

/** Kalorien je Tag als Säulen. Tippen oder Pfeiltasten wählen einen Tag. */
export function KcalChart({ days, ziel, selected, onSelect }: { days: { datum: string; kcal: number }[]; ziel: number; selected: string | undefined; onSelect: (d: string) => void }) {
  const [ref, W] = useWidth();
  const H = 200, L = 42, B = 24, T = 20;
  const max = Math.max(ziel * 1.15, ...days.map((d) => d.kcal));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const band = (W - L) / days.length;
  const bw = Math.max(2, Math.min(24, band - 2, band * 0.7));
  const every = days.length <= 7 ? 1 : Math.ceil(days.length / 4);
  const pick = (x: number) => { const d = days[Math.floor((x - L) / band)]; if (d) onSelect(d.datum); };
  const at = days.findIndex((d) => d.datum === selected);
  return (
    <div ref={ref}>
      <svg width={W} height={H} role="slider" tabIndex={0} aria-label="Tag im Kalorienverlauf wählen" aria-valuemin={0} aria-valuemax={days.length - 1} aria-valuenow={Math.max(0, at)}
        aria-valuetext={days[at] ? `${shortDate(days[at].datum)}: ${days[at].kcal ? `${n0(days[at].kcal)} kcal` : 'nichts eingetragen'}` : 'kein Tag gewählt'}
        className="block cursor-pointer rounded-lg"
        onClick={(e) => pick(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerMove={(e) => e.pointerType === 'mouse' && pick(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onKeyDown={(e) => { const s = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; const d = s && days[Math.min(days.length - 1, Math.max(0, (at < 0 ? days.length : at) + s))]; if (d) { e.preventDefault(); onSelect(d.datum); } }}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-linie)" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-leise)" className="tabular-nums">{n0(v)}</text>
          </g>
        ))}
        {at >= 0 && <rect x={L + at * band} y={T} width={band} height={H - T - B} fill="var(--color-hell)" />}
        {days.map((d, i) => {
          if (!d.kcal) return null;
          const x = L + i * band + (band - bw) / 2, h = y(0) - y(d.kcal), r = Math.min(4, bw / 2, h);
          return <path key={d.datum} d={`M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`} fill="var(--color-kobalt)" />;
        })}
        <line x1={L} x2={W} y1={y(ziel)} y2={y(ziel)} stroke="var(--color-leise)" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x={W} y={y(ziel) - 6} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--color-tinte)" stroke="#fff" strokeWidth="4" paintOrder="stroke">Ziel {n0(ziel)}</text>
        {days.map((d, i) => (days.length - 1 - i) % every === 0 && (
          <text key={d.datum} x={i === days.length - 1 && every > 1 ? W : L + (i + 0.5) * band} y={H - 6} textAnchor={i === days.length - 1 && every > 1 ? 'end' : 'middle'} fontSize="12" fill="var(--color-leise)">
            {days.length <= 7 ? parseDay(d.datum).toLocaleDateString('de-DE', { weekday: 'short' }) : shortDate(d.datum)}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Messwerte als blasse Punkte, geglätteter Trend als Linie. */
export function WeightChart({ raw, trend, ziel }: { raw: Weight[]; trend: Weight[]; ziel?: number }) {
  const [ref, W] = useWidth();
  const H = 220, L = 38, B = 24, T = 18, R = 12;
  const t = (k: string) => parseDay(k).getTime();
  const x0 = t(raw[0]!.datum), x1 = Math.max(t(raw.at(-1)!.datum), x0 + 6 * 86_400_000);
  const all = raw.map((r) => r.kg);
  const near = ziel !== undefined && Math.min(...all) - ziel < 8 ? ziel : undefined;
  const values = near === undefined ? all : [...all, near];
  const span = Math.max(2, Math.max(...values) - Math.min(...values));
  const step = Math.max(1, niceStep(span * 1.2, 4));
  const lo = Math.floor((Math.min(...values) - 0.3) / step) * step, hi = Math.ceil((Math.max(...values) + 0.3) / step) * step;
  const x = (k: string) => L + R + ((t(k) - x0) / (x1 - x0)) * (W - L - 2 * R);
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const last = trend.at(-1)!;
  return (
    <div ref={ref}>
      <svg width={W} height={H} role="img" aria-label={`Gewichtsverlauf von ${n1(raw[0]!.kg)} kg am ${shortDate(raw[0]!.datum)} bis Trend ${n1(last.kg)} kg am ${shortDate(last.datum)}`}>
        {Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step).map((v) => (
          <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-linie)" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-leise)">{v.toLocaleString('de-DE')}</text></g>
        ))}
        {near !== undefined && <><line x1={L} x2={W} y1={y(near)} y2={y(near)} stroke="var(--color-leise)" strokeWidth="1.5" strokeDasharray="6 4" /><text x={L + 4} y={y(near) - 6} fontSize="12" fontWeight="600" fill="var(--color-tinte)" stroke="#fff" strokeWidth="4" paintOrder="stroke">Ziel {n1(near)} kg</text></>}
        {raw.map((r) => <circle key={r.datum} cx={x(r.datum)} cy={y(r.kg)} r="4" fill="#aebbf2" stroke="#fff" strokeWidth="1.5"><title>{shortDate(r.datum)}: {n1(r.kg)} kg</title></circle>)}
        <polyline points={trend.map((r) => `${x(r.datum)},${y(r.kg)}`).join(' ')} fill="none" stroke="var(--color-kobalt)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last.datum)} cy={y(last.kg)} r="5" fill="var(--color-kobalt)" stroke="#fff" strokeWidth="2" />
        <text x={L} y={H - 6} fontSize="12" fill="var(--color-leise)">{shortDate(raw[0]!.datum)}</text>
        <text x={W} y={H - 6} textAnchor="end" fontSize="12" fill="var(--color-leise)">{shortDate(dayKey(new Date(x1)))}</text>
      </svg>
    </div>
  );
}
