import type { ReactNode } from 'react';
import type { Totals } from '../lib/nutrition';

const FARBEN = ['var(--color-eiweiss)', 'var(--color-kohlen)', 'var(--color-fett)'];
/** Anteile der drei Makros an den Kalorien, aufaddiert: [Eiweiß, Eiweiß + Kohlenhydrate, 1] */
const grenzen = (t: Totals) => {
  const k = [4 * t.eiweiss, 4 * t.kohlenhydrate, 9 * t.fett];
  const s = k[0]! + k[1]! + k[2]!;
  return s > 0 ? [k[0]! / s, (k[0]! + k[1]!) / s, 1] : [0, 1, 1];
};

/**
 * Der Teller ist Anzeige und Dekor zugleich, angelehnt an gestempelte Keramik: Jedes Blatt am Rand
 * steht für einen gleichen Teil des Ziels und trägt die Farbe des Makros, aus dem die Kalorien kommen.
 */
export function Teller({ makros, anteil = 1, blaetter = 24, className = '', label, children, malt = false }: {
  makros: Totals; anteil?: number; blaetter?: 12 | 24; className?: string; label?: string; children?: ReactNode; malt?: boolean;
}) {
  const g = grenzen(makros);
  const voll = Math.max(0, Math.min(1, anteil)) * blaetter;
  const drueber = Math.max(0, Math.min(1, anteil - 1)) * blaetter;
  const klein = blaetter === 12;
  const [r, h, b] = klein ? [40, 58, 17] : [79, 26, 8.5];
  const blatt = `M0,0C${b},${-h * 0.35} ${b},${-h * 0.82} 0,${-h}C${-b},${-h * 0.82} ${-b},${-h * 0.35} 0,0z`;
  return (
    <svg viewBox="0 0 240 240" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="120" cy="120" r="119" fill="#fff" />
      <circle cx="120" cy="120" r="114.5" fill="none" stroke="var(--color-kobalt)" strokeWidth={klein ? 4 : 1.5} />
      {!klein && <circle cx="120" cy="120" r="73" fill="none" stroke="var(--color-kobalt)" strokeWidth="1.5" />}
      <g transform="translate(120 120)">
        {Array.from({ length: blaetter }, (_, i) => {
          const fuell = Math.max(0, Math.min(1, voll - i));
          const f = FARBEN[g.findIndex((x) => (i + 0.5) / Math.max(voll, 0.5) <= x)] ?? FARBEN[2]!;
          return (
            <g key={i} transform={`rotate(${((i + 0.5) * 360) / blaetter})`}>
              <path d={blatt} transform={`translate(0 ${-r})`} fill="var(--color-hell)" />
              {fuell > 0 && <path d={blatt} transform={`translate(0 ${-r}) scale(${0.45 + 0.55 * fuell})`} fill={f} className={malt ? 'blatt' : undefined} style={malt ? { animationDelay: `${i * 22}ms` } : undefined} />}
              <circle r={klein ? 5 : 1.9} cy={klein ? -96 : -109} transform={`rotate(${180 / blaetter})`} fill={i < drueber ? 'var(--color-eiweiss)' : 'var(--color-kobalt)'} />
            </g>
          );
        })}
      </g>
      {klein && <circle cx="120" cy="120" r="24" fill="var(--color-kobalt)" />}
      {children}
    </svg>
  );
}

/** Während der Auswertung wird der Tellerrand rundum bemalt, in der Mitte liegt das Foto. */
export function MalTeller({ url }: { url?: string }) {
  return (
    <div className="relative mx-auto w-full max-w-80">
      <svg viewBox="0 0 240 240" className="block w-full" aria-hidden>
        <circle cx="120" cy="120" r="119" fill="#fff" />
        <g transform="translate(120 120)">
          {Array.from({ length: 24 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 15})`}>
              <path d="M0,-85C7,-93 7,-107 0,-113C-7,-107 -7,-93 0,-85z" fill="var(--color-hell)" />
              <path d="M0,-85C7,-93 7,-107 0,-113C-7,-107 -7,-93 0,-85z" fill={FARBEN[i % 3]} className="malen" style={{ animationDelay: `${i * 90}ms` }} />
            </g>
          ))}
        </g>
        <circle cx="120" cy="120" r="80" fill="var(--color-hell)" stroke="var(--color-kobalt)" strokeWidth="1.5" />
      </svg>
      {url && <img src={url} alt="Deine Mahlzeit" className="absolute inset-[17%] size-[66%] rounded-full object-cover" />}
    </div>
  );
}
