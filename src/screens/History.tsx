import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { KcalChart } from '../components/charts';
import { H2, MacroBars, Title } from '../components/ui';
import { dayKey, lastDays, longDate } from '../lib/dates';
import { db, saveProfile } from '../lib/db';
import { n0, n1 } from '../lib/format';
import { summarize } from '../lib/history';
import { bmr, kcalFloor, KCAL_PER_KG, measuredNeed, sumItems, targetFor } from '../lib/nutrition';
import { tageskompass } from '../lib/tageskompass';
import { hideToast, toast } from '../lib/toast';

export function History() {
  const [range, setRange] = useState(7);
  const [sel, setSel] = useState<string>();
  const [manuell, setManuell] = useState('');
  const today = dayKey();
  const data = useLiveQuery(async () => ({
    meals: await db.meals.where('datum').aboveOrEqual(lastDays(90)[0]!).toArray(),
    targets: await db.targets.toArray(), weights: await db.weights.toArray(), voll: (await db.volleTage.toArray()).map((t) => t.datum), profil: (await db.settings.get('ich'))?.profil,
  }), [today]);
  const s = useMemo(() => data && summarize(data.meals, data.targets, lastDays(range, today), today), [data, range, today]);
  const need = useMemo(() => {
    if (!data) return null;
    const m = new Map<string, number>();
    for (const x of data.meals) m.set(x.datum, (m.get(x.datum) ?? 0) + sumItems(x.items).kcal);
    return measuredNeed(m, data.weights, today);
  }, [data, today]);
  if (!data || !s) return null;
  const ziel = targetFor(today, data.targets);
  if (!ziel || !data.profil) return null;
  const p = data.profil;
  const kopieren = async () => {
    const paket = tageskompass(data.meals, data.voll), n = paket.tage.length, text = JSON.stringify(paket);
    setManuell('');
    if (!n) return toast({ text: 'In den letzten 7 Tagen ist nichts eingetragen.' });
    try { await navigator.clipboard.writeText(text); toast({ text: `Kopiert: ${n} ${n === 1 ? 'Tag' : 'Tage'}` }); }
    catch { hideToast(); setManuell(text); }
  };
  const pick = s.tage.find((d) => d.datum === sel);
  const vorschlag = need && Math.round(Math.max(need.bedarf - Math.min((p.tempo * KCAL_PER_KG) / 7, need.bedarf * 0.25), kcalFloor(p)) / 10) * 10;
  const plausibel = need && need.bedarf > bmr(p) * 0.9 && need.bedarf < bmr(p) * 2.6;

  return (
    <div className="grid gap-5">
      <Title>So hast du gegessen</Title>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Zeitraum">
        {[7, 30, 90].map((n) => <button key={n} className="chip" aria-pressed={range === n} onClick={() => { setRange(n); setSel(undefined); }}>{n} Tage</button>)}
      </div>
      {s.eingetragen === 0 ? (
        <div className="karte grid gap-3"><p>In diesem Zeitraum ist noch nichts eingetragen. Sobald du Mahlzeiten erfasst, siehst du hier Verlauf, Schnitt und die größten Kalorienquellen.</p><a href="#/neu" className="knopf haupt">Mahlzeit eintragen</a></div>
      ) : (
        <>
          <section className="karte grid gap-3">
            <div className="min-h-17">
              {pick ? (
                <a href={`#/heute/${pick.datum}`} className="flex items-center justify-between">
                  <span><span className="block font-semibold">{longDate(pick.datum)}</span><span className="text-leise">{pick.kcal ? `${n0(pick.kcal)} kcal. Eiweiß ${n0(pick.eiweiss)} g` : 'Nichts eingetragen'}</span></span>
                  <span className="flex min-h-11 items-center font-medium text-kobalt">Ansehen<ChevronRight size={18} aria-hidden /></span>
                </a>
              ) : (
                <p><span className="font-zahl text-5xl font-extrabold tracking-tight">{n0(s.schnitt.kcal)}</span> <span className="text-leise">kcal im Schnitt</span><span className="block text-leise">{s.eingetragen} von {s.moeglich} {s.moeglich === 1 ? 'Tag' : 'Tagen'} eingetragen{s.ohneHeute && ', ohne heute'}</span></p>
              )}
            </div>
            <KcalChart days={s.tage} ziel={ziel.kcal} selected={sel} onSelect={setSel} />
            <button className="knopf neben" onClick={kopieren}>Für Tageskompass kopieren</button>
            {manuell && (
              <label className="grid gap-2"><span role="alert">Kopieren hat nicht geklappt. Tipp in den Text und kopier ihn selbst.</span>
                <textarea readOnly rows={5} className="feld text-sm" value={manuell} onFocus={(e) => e.target.select()} />
              </label>
            )}
          </section>

          <section className="karte grid gap-3"><H2>Makros im Schnitt</H2><MacroBars ist={s.schnitt} ziel={ziel} /></section>

          <section className="karte grid gap-2">
            <H2>Was auffällt</H2>
            <ul className="grid list-disc gap-2 pl-5">{s.auffaellig.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>

          <section className="karte grid gap-3">
            <H2>Größte Kalorienquellen</H2>
            <ol className="grid gap-3">
              {s.quellen.map((q) => (
                <li key={q.name}>
                  <div className="mb-1 flex justify-between gap-3"><span className="min-w-0 truncate">{q.name}</span><span className="whitespace-nowrap tabular-nums">{n0(q.kcal)} kcal</span></div>
                  <div className="h-2 rounded-full bg-kobalt" style={{ width: `${Math.max(1, (q.kcal / s.quellen[0]!.kcal) * 100)}%` }} />
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <section className="karte grid gap-3">
        <H2>Dein echter Verbrauch</H2>
        {need && plausibel && vorschlag ? (
          <>
            <p>Du hast im Schnitt {n0(need.avg)} kcal eingetragen und dein Gewicht hat sich um {need.perWeek < 0 ? 'minus ' : 'plus '}{n1(Math.abs(need.perWeek))} kg pro Woche verändert. Daraus ergibt sich ein Verbrauch von etwa <b className="font-semibold">{n0(need.bedarf)} kcal</b>, gemessen an deinen Einträgen.</p>
            {Math.abs(vorschlag - ziel.kcal) >= 50 ? (
              <button className="knopf neben" onClick={async () => { await saveProfile(p, vorschlag); toast({ text: `Tagesziel ist jetzt ${n0(vorschlag)} kcal` }); }}>Tagesziel auf {n0(vorschlag)} kcal setzen</button>
            ) : <p className="text-leise">Dein Tagesziel passt dazu.</p>}
          </>
        ) : need ? <p className="text-leise">Tagebuch und Waage passen noch nicht zusammen. Meist fehlen Mahlzeiten oder das Gewicht schwankt gerade stark.</p>
          : <p className="text-leise">Trag in vier Wochen mindestens 14 volle Tage und 6 Mal dein Gewicht ein. Dann rechnet die App aus, wie viel du wirklich verbrauchst, und gleicht Schätzfehler der Fotos aus.</p>}
      </section>
    </div>
  );
}
