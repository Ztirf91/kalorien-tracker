import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, ChevronLeft, ChevronRight, GlassWater, Plus } from 'lucide-react';
import { Teller } from '../components/Teller';
import { MacroBars, MealPlate } from '../components/ui';
import { addDays, dayKey, dayName, isDay, longDate } from '../lib/dates';
import { db } from '../lib/db';
import { n0 } from '../lib/format';
import { getraenkeKcal, nurGetraenke } from '../lib/getraenke';
import { SLOTS, sumItems, targetFor } from '../lib/nutrition';
import { go, handOver } from '../lib/route';

export function Today({ tag }: { tag?: string }) {
  const today = dayKey();
  const day = isDay(tag) && tag <= today ? tag : today;
  const meals = useLiveQuery(() => db.meals.where('datum').equals(day).sortBy('zeit'), [day]);
  const targets = useLiveQuery(() => db.targets.toArray(), []);
  const voll = useLiveQuery(async () => !!(await db.volleTage.get(day)), [day]);
  if (!meals || !targets) return null;
  const ziel = targetFor(day, targets);
  const sum = sumItems(meals.flatMap((m) => m.items));
  const getrunken = getraenkeKcal(meals.flatMap((m) => m.items));
  const gruppen = [...SLOTS.map((name) => ({ name, list: meals.filter((m) => m.slot === name && !nurGetraenke(m)) })), { name: 'Getränke', list: meals.filter(nurGetraenke) }];
  const offen = meals.some((m) => m.offen);
  const rest = Math.round(ziel?.kcal ?? 0) - Math.round(sum.kcal);
  const nav = (d: string) => go(`heute/${d}`, true);

  return (
    <div className="grid gap-6">
      <section aria-label="Tagesstand" className="band grid gap-4 pb-5">
        <header className="flex items-center justify-between">
          <button className="icon -ml-2" aria-label="Vorheriger Tag" onClick={() => nav(addDays(day, -1))}><ChevronLeft /></button>
          <div className="text-center">
            <h1 className="font-zahl text-2xl leading-tight font-extrabold">{dayName(day)}</h1>
            <p className="text-sm text-leise">{longDate(day)}</p>
          </div>
          <button className={`icon -mr-2 ${day === today ? 'invisible' : ''}`} aria-label="Nächster Tag" onClick={() => nav(addDays(day, 1))}><ChevronRight /></button>
        </header>
        {ziel && (
          <>
            <Teller key={day} malt makros={sum} anteil={sum.kcal / Math.max(1, ziel.kcal)} className="tellerschatten mx-auto block w-full max-w-[min(264px,68vw)]" label={`${n0(sum.kcal)} von ${n0(ziel.kcal)} Kilokalorien, ${n0(Math.abs(rest))} ${rest >= 0 ? 'übrig' : 'über dem Ziel'}`}>
              <text x="120" y="129" textAnchor="middle" fontSize="54" fontWeight="800" letterSpacing="-1.5" fill="var(--color-tinte)" style={{ fontFamily: 'var(--font-zahl)' }}>{n0(Math.abs(rest))}</text>
              <text x="120" y="148" textAnchor="middle" fontSize="12.5" fontWeight="500" fill="#565f86">{rest >= 0 ? 'kcal übrig' : 'kcal über Ziel'}</text>
            </Teller>
            <p className="text-center text-leise">{n0(sum.kcal)} von {n0(ziel.kcal)} kcal gegessen{getrunken >= 0.5 && <span className="block">davon {n0(getrunken)} kcal aus Getränken</span>}</p>
            <MacroBars ist={sum} ziel={ziel} />
          </>
        )}
        <div className="flex gap-2">
          <label className="knopf min-h-14 flex-1 cursor-pointer bg-white px-3 whitespace-nowrap text-kobalt">
            <Camera aria-hidden />Essen fotografieren
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { handOver(f); go(`neu/${day}`); } }} />
          </label>
          <a href={`#/neu/${day}`} className="knopf min-h-14 w-14 border-2 border-white px-0" aria-label="Anders eintragen"><Plus aria-hidden /></a>
        </div>
        <a href={`#/trinken/${day}`} className="knopf border-2 border-white"><GlassWater size={20} aria-hidden />Getränk eintragen</a>
      </section>

      {meals.length === 0 && <p className="mx-auto max-w-72 py-2 text-center text-leise">{day === today ? 'Noch nichts eingetragen. Fotografier deine nächste Mahlzeit, bevor du isst.' : 'An diesem Tag ist nichts eingetragen.'}</p>}

      {gruppen.map(({ name, list }) => {
        if (!list.length) return null;
        return (
          <section key={name}>
            <div className="flex items-baseline justify-between">
              <h2 className="font-zahl text-xl font-bold">{name}</h2>
              {list.length > 1 && <span className="text-leise tabular-nums">{n0(sumItems(list.flatMap((m) => m.items)).kcal)} kcal</span>}
            </div>
            <ul>
              {list.map((m) => {
                const t = sumItems(m.items);
                return (
                  <li key={m.id}>
                    <a href={`#/mahlzeit/${m.id}`} className="flex items-center gap-4 py-2">
                      <MealPlate meal={m} className="size-22 flex-none" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 leading-snug font-medium">{m.titel}</span>
                        <span className="text-sm text-leise tabular-nums">{m.offen ? 'Noch nicht ausgewertet' : name === 'Getränke' ? '' : `${n0(t.eiweiss)} g Eiweiß`}</span>
                      </span>
                      {!m.offen && <span className="text-right tabular-nums"><b className="block font-zahl text-2xl leading-none font-bold">{n0(t.kcal)}</b><span className="text-sm text-leise">kcal</span></span>}
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {meals.length > 0 && (
        <label className={`flex min-h-14 items-center justify-between gap-4 border-t border-linie pt-4 ${offen ? '' : 'cursor-pointer'}`}>
          <span><span className="block font-semibold">Tag vollständig</span><span className="text-sm text-leise">{offen ? 'Werte erst das gemerkte Foto aus.' : 'Alles eingetragen, was du gegessen und getrunken hast.'}</span></span>
          <input type="checkbox" role="switch" aria-label="Tag vollständig" className="schalter" disabled={offen} checked={!!voll && !offen} onChange={(e) => void (e.target.checked ? db.volleTage.put({ datum: day }) : db.volleTage.delete(day))} />
        </label>
      )}
    </div>
  );
}
