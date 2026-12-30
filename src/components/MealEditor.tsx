import { ChevronDown, Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { n0, uid } from '../lib/format';
import { itemTotals, kcalRange, SLOTS, sumItems, type Item, type Slot } from '../lib/nutrition';
import { Field, MacroBars, NumField } from './ui';

export interface Draft { titel: string; slot: Slot; items: Item[] }
export const emptyItem = (): Item => ({ id: uid(), name: '', gramm: 100, kcal_100: 0, eiweiss_100: 0, kohlenhydrate_100: 0, fett_100: 0 });
/** Eine selbst gesetzte Menge gilt als sicher, damit verschwindet ihre Spanne. */
const setGrams = (i: Item, gramm: number): Item => ({ ...i, gramm, gramm_min: gramm, gramm_max: gramm, unsicher: false });

export function draftError(d: Draft) {
  if (!d.items.length) return 'Füg mindestens ein Lebensmittel hinzu.';
  if (d.items.some((i) => !i.name.trim())) return 'Gib jedem Lebensmittel einen Namen.';
  if (d.items.some((i) => !(i.gramm > 0))) return 'Jede Menge muss über 0 g liegen.';
  if (d.items.some((i) => i.kcal_100 > 900 || i.eiweiss_100 + i.kohlenhydrate_100 + i.fett_100 > 101)) return 'Prüf die Nährwerte: pro 100 g sind höchstens 900 kcal und zusammen 100 g Makros möglich.';
  return null;
}

function Row({ item, startOpen, onChange, onDelete }: { item: Item; startOpen: boolean; onChange: (i: Item) => void; onDelete: () => void }) {
  const [open, setOpen] = useState(startOpen);
  const t = itemTotals(item);
  const step = item.gramm < 30 ? 5 : item.gramm < 200 ? 10 : 25;
  const nudge = (d: number) => onChange(setGrams(item, Math.max(1, Math.round((item.gramm + d) / step) * step || step)));
  const name = item.name || 'Neues Lebensmittel';
  return (
    <li className="border-linie py-3 not-first:border-t">
      <button className="flex min-h-11 w-full items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="font-medium">{name}</span>
          {item.unsicher && <span className="ml-2 inline-block rounded-full bg-warnflaeche px-2 text-sm text-warntinte">unsicher</span>}
        </span>
        <span className="tabular-nums"><b className="font-semibold">{n0(t.kcal)}</b> kcal</span>
        <ChevronDown size={18} aria-hidden className={`text-leise transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className="mt-1 flex items-center gap-2">
        <button className="icon bg-hell text-kobalt" aria-label={`${name}: weniger`} onClick={() => nudge(-step)}><Minus size={20} /></button>
        <GramInput name={name} ml={item.getraenk} value={item.gramm} onValue={(g) => onChange(setGrams(item, g))} />
        <button className="icon bg-hell text-kobalt" aria-label={`${name}: mehr`} onClick={() => nudge(step)}><Plus size={20} /></button>
        <button className="icon ml-auto text-leise" aria-label={`${name} entfernen`} onClick={onDelete}><Trash2 size={20} /></button>
      </div>
      {open && (
        <div className="mt-3 grid gap-3">
          <Field label="Name" value={item.name} maxLength={80} onChange={(e) => onChange({ ...item, name: e.target.value })} />
          <p className="-mb-1 text-leise">Nährwerte pro 100 {item.getraenk ? 'ml' : 'g'}</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Kalorien" value={item.kcal_100} onValue={(v = 0) => onChange({ ...item, kcal_100: v })} />
            <NumField label="Eiweiß" unit="g" value={item.eiweiss_100} onValue={(v = 0) => onChange({ ...item, eiweiss_100: v })} />
            <NumField label="Kohlenhydrate" unit="g" value={item.kohlenhydrate_100} onValue={(v = 0) => onChange({ ...item, kohlenhydrate_100: v })} />
            <NumField label="Fett" unit="g" value={item.fett_100} onValue={(v = 0) => onChange({ ...item, fett_100: v })} />
          </div>
        </div>
      )}
    </li>
  );
}

function GramInput({ name, ml, value, onValue }: { name: string; ml?: boolean; value: number; onValue: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <span className="relative">
      <input className="feld min-h-11 w-24 py-1 pr-8 text-right tabular-nums" inputMode="numeric" aria-label={`${name}: Menge in ${ml ? 'Milliliter' : 'Gramm'}`} value={text ?? String(Math.round(value))}
        onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
        onChange={(e) => { const s = e.target.value.replace(/\D/g, '').slice(0, 4); setText(s); if (+s > 0) onValue(+s); }} />
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-leise">{ml ? 'ml' : 'g'}</span>
    </span>
  );
}

export function MealEditor({ draft, onChange, frage }: { draft: Draft; onChange: (d: Draft) => void; frage?: React.ReactNode }) {
  const [fresh, setFresh] = useState<string>();
  const sum = sumItems(draft.items);
  const range = kcalRange(draft.items);
  const items = (f: (i: Item[]) => Item[]) => onChange({ ...draft, items: f(draft.items) });
  return (
    <div className="grid gap-6">
      <section aria-label="Summe" className="grid gap-4">
        <div>
          <p aria-live="polite"><span className="font-zahl text-[64px] leading-none font-extrabold tracking-tight">{n0(sum.kcal)}</span> <span className="text-leise">kcal</span></p>
          {range && <p className="mt-1 text-leise">Wahrscheinlich zwischen {n0(range[0])} und {n0(range[1])}.</p>}
        </div>
        <MacroBars ist={sum} />
      </section>
      {frage}
      <Field label="Mahlzeit" value={draft.titel} maxLength={60} onChange={(e) => onChange({ ...draft, titel: e.target.value })} />
      <fieldset>
        <legend className="sr-only">Tageszeit</legend>
        <div className="grid grid-cols-2 gap-2">
          {SLOTS.map((s) => <button key={s} type="button" className="chip" aria-pressed={draft.slot === s} onClick={() => onChange({ ...draft, slot: s })}>{s}</button>)}
        </div>
      </fieldset>
      <section className="karte">
        <h2 className="font-zahl text-xl font-bold">Was auf dem Teller ist</h2>
        <ul>
          {draft.items.map((i) => (
            <Row key={i.id} item={i} startOpen={i.id === fresh || !i.name} onChange={(n) => items((l) => l.map((x) => (x.id === i.id ? n : x)))} onDelete={() => items((l) => l.filter((x) => x.id !== i.id))} />
          ))}
        </ul>
        <button className="knopf neben mt-2 w-full" onClick={() => { const n = emptyItem(); setFresh(n.id); items((l) => [...l, n]); }}><Plus size={20} aria-hidden />Lebensmittel hinzufügen</button>
      </section>
      {draft.items.length > 0 && (
        <section>
          <p className="mb-2 font-medium">Nicht alles gegessen?</p>
          <div className="grid grid-cols-3 gap-2">
            {([['Ein Viertel', 0.25], ['Die Hälfte', 0.5], ['Drei Viertel', 0.75]] as const).map(([l, k]) => (
              <button key={k} className="chip px-2" onClick={() => items((list) => list.map((i) => ({ ...i, gramm: Math.max(1, i.gramm * k), gramm_min: i.gramm_min === undefined ? undefined : i.gramm_min * k, gramm_max: i.gramm_max === undefined ? undefined : i.gramm_max * k })))}>{l}</button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export const BottomBar = ({ children }: { children: React.ReactNode }) => (
  <div className="fixed inset-x-0 bottom-0 z-20 border-t border-linie bg-karte px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]"><div className="mx-auto flex max-w-md gap-2">{children}</div></div>
);
