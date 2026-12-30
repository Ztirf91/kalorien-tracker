import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { db, type Meal } from '../lib/db';
import { n0, parseNum } from '../lib/format';
import { sumItems } from '../lib/nutrition';
import { Teller } from './Teller';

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
          <label key={o.value} className="chip wahl flex cursor-pointer items-center py-2.5">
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
/** Jede Mahlzeit liegt auf einem Teller: mit Foto oder mit einem Muster aus ihren Makros. */
export function MealPlate({ meal, className }: { meal: Meal; className: string }) {
  const url = useBlobUrl(useLiveQuery(async () => (meal.hatFoto ? db.photos.get(meal.id) : undefined), [meal.id, meal.hatFoto])?.blob);
  return meal.hatFoto
    ? <span aria-hidden className={`block rounded-full border-2 border-kobalt bg-white p-1 ${className}`}>{url && <img src={url} alt="" className="size-full rounded-full object-cover" />}</span>
    : <Teller makros={sumItems(meal.items)} blaetter={12} className={className} />;
}

export const MACROS = [
  { key: 'eiweiss', label: 'Eiweiß', farbe: 'var(--color-eiweiss)' },
  { key: 'kohlenhydrate', label: 'Kohlenhydrate', farbe: 'var(--color-kohlen)' },
  { key: 'fett', label: 'Fett', farbe: 'var(--color-fett)' },
] as const;

/** Drei Spalten statt drei Zeilen. Balken nur mit Ziel, sonst zeigt ein Punkt die Farbe auf dem Teller. */
export function MacroBars({ ist, ziel }: { ist: Record<(typeof MACROS)[number]['key'], number>; ziel?: Record<(typeof MACROS)[number]['key'], number> }) {
  return (
    <dl className="grid grid-cols-3 gap-3">
      {MACROS.map((m) => (
        <div key={m.key} className="flex min-w-0 flex-col">
          <dt className="flex items-center gap-1.5 text-[13px] text-leise">{!ziel && <span className="size-2 flex-none rounded-full" style={{ background: m.farbe }} />}{m.label}</dt>
          <dd className="tabular-nums"><b className="font-zahl text-xl font-bold">{n0(ist[m.key])}</b><span className="text-sm text-leise">{ziel && ` / ${n0(ziel[m.key])}`} g</span></dd>
          {ziel && (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-linie">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, (ist[m.key] / Math.max(1, ziel[m.key])) * 100)}%`, background: m.farbe }} />
            </div>
          )}
        </div>
      ))}
    </dl>
  );
}

export const Notice = ({ children }: { children: ReactNode }) => <div className="rounded-2xl bg-warnflaeche p-4 text-warntinte">{children}</div>;
/** Blaues Kopffeld bis zum Bildschirmrand. */
export const Title = ({ children, aktion, unter }: { children: ReactNode; aktion?: ReactNode; unter?: ReactNode }) => (
  <header className="band pb-6">
    <div className="flex min-h-11 items-center justify-between gap-2"><h1 className="font-zahl text-[32px] leading-[1.05] font-extrabold tracking-tight">{children}</h1>{aktion}</div>
    {unter}
  </header>
);
export const H2 = ({ children }: { children: ReactNode }) => <h2 className="font-zahl text-xl font-bold">{children}</h2>;
