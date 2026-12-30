import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { db } from '../lib/db';
import { n0, parseNum } from '../lib/format';

export function Field({ label, error, hint, unit, ...p }: { label: string; error?: string; hint?: string; unit?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}{unit && <span className="font-normal text-leise"> in {unit}</span>}</label>
      <input id={id} className="feld" autoComplete="off" aria-invalid={!!error} aria-describedby={`${id}-h`} {...p} />
      <p id={`${id}-h`} aria-live="polite" className={`text-sm ${error ? 'mt-1 text-eiweiss' : hint ? 'mt-1 text-leise' : ''}`}>{error ?? hint}</p>
    </div>
  );
}

/** Zahlfeld, das Komma versteht und halbfertige Eingaben nicht wegwirft. */
export function NumField({ value, onValue, ...p }: { value: number | undefined; onValue: (n: number | undefined) => void; label: string; error?: string; hint?: string; unit?: string }) {
  const show = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));
  const [text, setText] = useState(show(value));
  useEffect(() => { if (parseNum(text) !== value) setText(show(value)); }, [value]);
  return <Field inputMode="decimal" value={text} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value); onValue(parseNum(e.target.value)); }} {...p} />;
}

export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; sub?: string }[]; value: T | undefined; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="grid gap-2">
        {options.map((o) => (
          <label key={o.value} className="chip flex cursor-pointer items-center py-2.5">
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}{o.sub && <span className="block text-sm font-normal">{o.sub}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function useBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
export function MealPhoto({ id, className }: { id: string; className: string }) {
  const url = useBlobUrl(useLiveQuery(() => db.photos.get(id), [id])?.blob);
  return url ? <img src={url} alt="" className={`object-cover ${className}`} /> : <div className={`bg-hell ${className}`} />;
}

export function Ring({ gegessen, ziel }: { gegessen: number; ziel: number }) {
  const R = 84, U = 2 * Math.PI * R;
  const part = ziel > 0 ? Math.min(1, gegessen / ziel) : 0;
  const rest = Math.round(ziel) - Math.round(gegessen);
  return (
    <svg viewBox="0 0 200 200" className="mx-auto block w-52" role="img" aria-label={`${n0(gegessen)} von ${n0(ziel)} Kilokalorien, ${n0(Math.abs(rest))} ${rest >= 0 ? 'übrig' : 'über dem Ziel'}`}>
      <circle cx="100" cy="100" r={R} fill="none" stroke="var(--color-linie)" strokeWidth="15" />
      {part > 0 && <circle cx="100" cy="100" r={R} fill="none" stroke="var(--color-blatt)" strokeWidth="15" strokeLinecap="round" strokeDasharray={`${Math.max(0.5, part * U)} ${U}`} transform="rotate(-90 100 100)" style={{ transition: 'stroke-dasharray .5s ease-out' }} />}
      <text x="100" y="106" textAnchor="middle" fontSize="50" fontWeight="650" letterSpacing="-1.5" fill="var(--color-tinte)" style={{ fontFamily: 'var(--font-zahl)' }}>{n0(Math.abs(rest))}</text>
      <text x="100" y="130" textAnchor="middle" fontSize="15" fill="var(--color-leise)">{rest >= 0 ? 'kcal übrig' : 'kcal über Ziel'}</text>
    </svg>
  );
}

export const MACROS = [
  { key: 'eiweiss', label: 'Eiweiß', farbe: 'var(--color-eiweiss)' },
  { key: 'kohlenhydrate', label: 'Kohlenhydrate', farbe: 'var(--color-kohlen)' },
  { key: 'fett', label: 'Fett', farbe: 'var(--color-fett)' },
] as const;

export function MacroBars({ ist, ziel }: { ist: Record<(typeof MACROS)[number]['key'], number>; ziel?: Record<(typeof MACROS)[number]['key'], number> }) {
  return (
    <dl className="grid gap-3">
      {MACROS.map((m) => (
        <div key={m.key}>
          <div className="mb-1 flex justify-between">
            <dt>{m.label}</dt>
            <dd className="tabular-nums"><b className="font-semibold">{n0(ist[m.key])}</b>{ziel && <span className="text-leise"> / {n0(ziel[m.key])}</span>} g</dd>
          </div>
          {ziel && (
            <div className="h-2 overflow-hidden rounded-full bg-linie">
              <div className="h-full rounded-full" style={{ width: `${ziel[m.key] > 0 ? Math.min(100, (ist[m.key] / ziel[m.key]) * 100) : 0}%`, background: m.farbe, transition: 'width .5s ease-out' }} />
            </div>
          )}
        </div>
      ))}
    </dl>
  );
}

export const Notice = ({ children }: { children: ReactNode }) => <div className="rounded-2xl bg-warnflaeche p-4 text-warntinte">{children}</div>;
export const Title = ({ children }: { children: ReactNode }) => <h1 className="font-zahl text-[28px] leading-tight font-semibold tracking-tight">{children}</h1>;
export const H2 = ({ children }: { children: ReactNode }) => <h2 className="text-lg font-semibold">{children}</h2>;
