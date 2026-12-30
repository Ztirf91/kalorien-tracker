import { Minus, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { BottomBar } from '../components/MealEditor';
import { Title } from '../components/ui';
import { dayKey, dayName, isDay } from '../lib/dates';
import { saveMeal } from '../lib/db';
import { n0, uid } from '../lib/format';
import { GETRAENKE, menge, trinkItem, trinkKcal, trinkTitel, type Getraenk } from '../lib/getraenke';
import { slotFor } from '../lib/nutrition';
import { go } from '../lib/route';
import { toast } from '../lib/toast';

export function Trinken({ tag }: { tag?: string }) {
  const day = isDay(tag) && tag <= dayKey() ? tag : dayKey();
  const [wahl, setWahl] = useState<Getraenk>();
  const [ml, setMl] = useState(0);
  const [anzahl, setAnzahl] = useState(1);
  const [fehler, setFehler] = useState('');
  const [saving, setSaving] = useState(false);
  const back = () => go(`heute/${day}`, true);
  const kopf = (t: string) => <Title aktion={<button className="icon -mr-2" aria-label="Abbrechen" onClick={back}><X /></button>}>{t}</Title>;

  if (!wahl)
    return (
      <div className="grid gap-5">
        {kopf('Was hast du getrunken?')}
        {day !== dayKey() && <p className="text-leise">Für {dayName(day)}</p>}
        <div className="grid grid-cols-2 gap-2">
          {GETRAENKE.map((g) => (
            <button key={g.name} className="chip py-2.5 text-left" onClick={() => { setWahl(g); setMl(g.standard); setAnzahl(1); scrollTo(0, 0); }}>
              <span className="block">{g.name}</span><span className="block text-sm font-normal text-leise">{menge(g.standard)}, {n0(trinkKcal(g, g.standard))} kcal</span>
            </button>
          ))}
        </div>
        <a href={`#/neu/${day}`} className="knopf neben">Etwas anderes beschreiben</a>
        <p className="text-sm text-leise">Das sind Richtwerte. Cocktails schwanken je nach Rezept stark.</p>
      </div>
    );

  const speichern = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveMeal({ id: uid(), datum: day, zeit: Date.now(), slot: slotFor(), quelle: 'manuell', titel: trinkTitel(wahl, ml, anzahl), items: [trinkItem(wahl, ml, anzahl)] });
      toast({ text: 'Eingetragen' });
      back();
    } catch { setFehler('Speichern ging nicht. Vielleicht ist der Speicher deines Handys voll.'); setSaving(false); }
  };
  return (
    <div className="grid gap-6">
      {kopf(wahl.name)}
      <p aria-live="polite"><span className="font-zahl text-[64px] leading-none font-extrabold tracking-tight">{n0(trinkKcal(wahl, ml, anzahl))}</span> <span className="text-leise">kcal</span></p>
      <fieldset>
        <legend className="mb-1.5 font-medium">Größe</legend>
        <div className="grid grid-cols-3 gap-2">{wahl.groessen.map((g) => <button key={g} type="button" className="chip px-2" aria-pressed={ml === g} onClick={() => setMl(g)}>{menge(g)}</button>)}</div>
      </fieldset>
      <div>
        <p className="mb-1.5 font-medium">Anzahl</p>
        <div className="flex items-center gap-4">
          <button className="icon bg-hell text-kobalt" aria-label="Weniger" disabled={anzahl === 1} onClick={() => setAnzahl(anzahl - 1)}><Minus size={20} /></button>
          <output className="min-w-8 text-center font-zahl text-3xl font-bold tabular-nums" aria-label="Anzahl">{anzahl}</output>
          <button className="icon bg-hell text-kobalt" aria-label="Mehr" disabled={anzahl === 20} onClick={() => setAnzahl(anzahl + 1)}><Plus size={20} /></button>
        </div>
      </div>
      <button className="knopf neben" onClick={() => setWahl(undefined)}>Anderes Getränk</button>
      <p role="alert" className="text-eiweiss empty:hidden">{fehler}</p>
      <BottomBar><button className="knopf haupt flex-1" disabled={saving} onClick={() => void speichern()}>Eintragen</button></BottomBar>
    </div>
  );
}
