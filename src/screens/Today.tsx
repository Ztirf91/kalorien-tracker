import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ChevronLeft, ChevronRight, ImageOff, Plus } from 'lucide-react';
import { MacroBars, MealPhoto, Ring } from '../components/ui';
import { addDays, dayKey, dayName, isDay, longDate } from '../lib/dates';
import { db } from '../lib/db';
import { n0 } from '../lib/format';
import { SLOTS, sumItems, targetFor } from '../lib/nutrition';
import { go, handOver } from '../lib/route';

export function Today({ tag }: { tag?: string }) {
  const today = dayKey();
  const day = isDay(tag) && tag <= today ? tag : today;
  const meals = useLiveQuery(() => db.meals.where('datum').equals(day).sortBy('zeit'), [day]);
  const targets = useLiveQuery(() => db.targets.toArray(), []);
  if (!meals || !targets) return null;
  const ziel = targetFor(day, targets);
  const sum = sumItems(meals.flatMap((m) => m.items));
  const nav = (d: string) => go(`heute/${d}`, true);

  return (
    <div className="grid gap-4">
      <header className="flex items-center justify-between">
        <button className="icon text-tief" aria-label="Vorheriger Tag" onClick={() => nav(addDays(day, -1))}><ChevronLeft /></button>
        <div className="text-center">
          <h1 className="font-zahl text-xl leading-tight font-semibold">{dayName(day)}</h1>
          <p className="text-sm text-leise">{longDate(day)}</p>
        </div>
        <button className={`icon text-tief ${day === today ? 'invisible' : ''}`} aria-label="Nächster Tag" onClick={() => nav(addDays(day, 1))}><ChevronRight /></button>
      </header>

      {ziel && (
        <section aria-label="Tagesstand" className="grid gap-4">
          <Ring gegessen={sum.kcal} ziel={ziel.kcal} />
          <p className="-mt-2 text-center text-leise">{n0(sum.kcal)} von {n0(ziel.kcal)} kcal gegessen</p>
          <MacroBars ist={sum} ziel={ziel} />
        </section>
      )}

      <div className="flex gap-2">
        <label className="knopf haupt min-h-14 flex-1 cursor-pointer text-[17px]">
          <Camera aria-hidden />Essen fotografieren
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { handOver(f); go(`neu/${day}`); } }} />
        </label>
        <a href={`#/neu/${day}`} className="knopf neben min-h-14 w-14 px-0" aria-label="Anders eintragen"><Plus aria-hidden /></a>
      </div>

      {meals.length === 0 && <p className="py-4 text-center text-leise">{day === today ? 'Noch nichts eingetragen. Fotografier deine nächste Mahlzeit, bevor du isst.' : 'An diesem Tag ist nichts eingetragen.'}</p>}

      {SLOTS.map((slot) => {
        const list = meals.filter((m) => m.slot === slot);
        if (!list.length) return null;
        return (
          <section key={slot}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-semibold">{slot}</h2>
              <span className="text-leise tabular-nums">{n0(sumItems(list.flatMap((m) => m.items)).kcal)} kcal</span>
            </div>
            <ul className="overflow-hidden rounded-[18px] bg-karte">
              {list.map((m) => {
                const t = sumItems(m.items);
                return (
                  <li key={m.id} className="border-linie not-first:border-t">
                    <a href={`#/mahlzeit/${m.id}`} className="flex items-center gap-3 p-3">
                      {m.hatFoto ? <MealPhoto id={m.id} className="size-14 flex-none rounded-xl" /> : <span aria-hidden className="grid size-14 flex-none place-items-center rounded-xl bg-hell text-leise"><ImageOff size={20} /></span>}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 leading-snug font-medium">{m.titel}</span>
                        <span className="flex gap-3 text-sm text-leise tabular-nums">{m.offen ? 'Noch nicht ausgewertet' : <><span>E {n0(t.eiweiss)} g</span><span>K {n0(t.kohlenhydrate)} g</span><span>F {n0(t.fett)} g</span></>}</span>
                      </span>
                      {!m.offen && <span className="font-semibold tabular-nums">{n0(t.kcal)}</span>}
                      <ChevronRight size={18} className="text-leise" aria-hidden />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
