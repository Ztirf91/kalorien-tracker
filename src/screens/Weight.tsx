import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { WeightChart } from '../components/charts';
import { H2, NumField, Title } from '../components/ui';
import { addDays, dayKey, longDate } from '../lib/dates';
import { db } from '../lib/db';
import { n1 } from '../lib/format';
import { slopePerDay, weightTrend } from '../lib/nutrition';
import { toast } from '../lib/toast';

export function WeightScreen() {
  const today = dayKey();
  const [kg, setKg] = useState<number>();
  const [datum, setDatum] = useState(today);
  const [err, setErr] = useState<string>();
  const weights = useLiveQuery(() => db.weights.orderBy('datum').toArray(), []);
  const profil = useLiveQuery(() => db.settings.get('ich'), [])?.profil;
  if (!weights) return null;
  const shown = weights.filter((w) => w.datum >= addDays(today, -180));
  const trend = weightTrend(weights).filter((w) => w.datum >= addDays(today, -180));
  const last = trend.at(-1);
  const recent = weights.filter((w) => w.datum >= addDays(today, -28));
  const long = recent.length >= 4 && recent[0]!.datum <= addDays(recent.at(-1)!.datum, -10);
  const week = long ? slopePerDay(recent) * 7 : null;
  return (
    <div className="grid gap-5">
      <Title>Gewicht</Title>
      <form noValidate className="karte grid gap-3" onSubmit={async (e) => {
        e.preventDefault();
        if (kg === undefined || kg < 30 || kg > 350) return setErr('Gewicht zwischen 30 und 350 kg angeben');
        await db.weights.put({ datum, kg });
        setKg(undefined);
        toast({ text: 'Gewicht eingetragen' });
      }}>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="Gewicht" unit="kg" value={kg} onValue={(v) => { setKg(v); setErr(undefined); }} error={err} />
          <div><label htmlFor="wtag" className="mb-1.5 block font-medium">Tag</label><input id="wtag" type="date" className="feld" max={today} value={datum} onChange={(e) => setDatum(e.target.value && e.target.value <= today ? e.target.value : today)} /></div>
        </div>
        <button className="knopf haupt">Gewicht eintragen</button>
      </form>
      {last && shown.length > 0 && (
        <section className="karte grid gap-3">
          <div>
            <p><span className="font-zahl text-4xl font-semibold tracking-tight">{n1(last.kg)}</span> <span className="text-leise">kg im Trend</span></p>
            <p className="text-leise">{week === null ? 'Wieg dich ein paar Mal pro Woche, dann zeigt sich eine Richtung.' : Math.abs(week) < 0.1 ? 'Dein Gewicht ist in den letzten Wochen stabil.' : `Zuletzt ${week < 0 ? 'minus' : 'plus'} ${n1(Math.abs(week))} kg pro Woche.`}</p>
          </div>
          <WeightChart raw={shown} trend={trend} ziel={profil?.tempo ? profil.zielgewicht : undefined} />
          <p className="text-sm text-leise">Punkte sind Messwerte, die Linie ist der Trend. Wasser und Salz lassen das Gewicht von Tag zu Tag schwanken, deshalb zählt die Linie.</p>
        </section>
      )}
      {weights.length > 0 && (
        <section className="grid gap-2">
          <H2>Einträge</H2>
          <ul className="rounded-[18px] bg-karte px-4">
            {weights.toReversed().slice(0, 30).map((w) => (
              <li key={w.datum} className="flex items-center justify-between border-linie not-first:border-t">
                <span>{longDate(w.datum)}</span>
                <span className="flex items-center gap-1 tabular-nums"><b className="font-semibold">{n1(w.kg)} kg</b><button className="icon text-leise" aria-label={`Eintrag vom ${longDate(w.datum)} löschen`} onClick={async () => { await db.weights.delete(w.datum); toast({ text: 'Gelöscht', aktion: { label: 'Rückgängig', run: () => db.weights.put(w) } }); }}><Trash2 size={18} /></button></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
