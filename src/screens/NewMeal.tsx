import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Image as ImageIcon, PencilLine, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnalyzeProblem, toItems, useAnalyzer } from '../components/Analyzer';
import { BottomBar, draftError, emptyItem, MealEditor, type Draft } from '../components/MealEditor';
import { MalTeller } from '../components/Teller';
import { H2, Notice, Title, useBlobUrl } from '../components/ui';
import { AnalyzeError, shrink } from '../lib/analyze';
import { addDays, dayKey, dayName, isDay } from '../lib/dates';
import { db, repeatMeal, saveMeal, type Meal } from '../lib/db';
import { n0, uid } from '../lib/format';
import { slotFor, sumItems } from '../lib/nutrition';
import { clearHandOver, go, takeOver } from '../lib/route';
import { toast } from '../lib/toast';

export function NewMeal({ tag }: { tag?: string }) {
  const day = isDay(tag) && tag <= dayKey() ? tag : dayKey();
  const [foto, setFoto] = useState<Blob>();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Draft>();
  const [frage, setFrage] = useState<{ frage: string; antworten: string[] } | null>(null);
  const [fehler, setFehler] = useState('');
  const [saving, setSaving] = useState(false);
  const url = useBlobUrl(foto);
  const back = () => go(`heute/${day}`, true);
  const ai = useAnalyzer((a) => {
    setDraft((d) => ({ titel: a.titel, slot: d?.slot ?? slotFor(), items: toItems(a) }));
    setFrage(a.rueckfrage);
    scrollTo(0, 0);
  });

  const take = async (f: File | undefined) => {
    if (!f) return;
    setFehler('');
    try { setFoto(await shrink(f)); } catch (e) { setFehler(e instanceof AnalyzeError ? e.message : 'Dieses Bild lässt sich nicht öffnen.'); }
  };
  useEffect(() => { void take(takeOver()); clearHandOver(); }, []);

  const recent = useLiveQuery(async () => {
    const by = new Map<string, { meal: Meal; n: number }>();
    for (const m of await db.meals.where('datum').aboveOrEqual(addDays(dayKey(), -60)).sortBy('zeit')) {
      if (m.offen || !m.items.length) continue;
      const k = m.titel.toLowerCase();
      by.set(k, { meal: m, n: (by.get(k)?.n ?? 0) + 1 });
    }
    return [...by.values()].sort((a, b) => b.n - a.n || b.meal.zeit - a.meal.zeit).slice(0, 6).map((x) => x.meal);
  }, []);

  const store = async (extra?: Partial<Meal>) => {
    if (saving) return;
    setSaving(true);
    try {
      const d = draft ?? { titel: 'Foto von eben', slot: slotFor(), items: [] };
      await saveMeal({ id: uid(), datum: day, zeit: Date.now(), quelle: foto ? 'foto' : text.trim() ? 'text' : 'manuell', hinweis: text.trim() || undefined, ...d, titel: d.titel.trim() || d.items[0]?.name || 'Mahlzeit', ...extra }, foto);
      toast({ text: extra?.offen ? 'Foto gemerkt' : 'Eingetragen' });
      back();
    } catch { setFehler('Speichern ging nicht. Vielleicht ist der Speicher deines Handys voll.'); setSaving(false); }
  };
  const save = () => { const e = draftError(draft!); if (e) return setFehler(e); void store(); };

  const head = (t: string, unter?: React.ReactNode) => (
    <Title aktion={<button className="icon -mr-2" aria-label="Abbrechen" onClick={back}><X /></button>} unter={unter}>{t}</Title>
  );

  if (ai.busy)
    return (
      <div className="grid gap-5" aria-busy="true">
        {head('Wird ausgewertet', <div className="pt-6 pb-2"><MalTeller url={url} /></div>)}
        <p role="status" className="text-center text-leise">Zutaten und Mengen werden geschätzt. Das dauert meist einige Sekunden.</p>
        <button className="knopf neben" onClick={ai.cancel}>Abbrechen</button>
      </div>
    );

  if (draft)
    return (
      <div className="grid gap-4">
        {head(foto || text ? 'Stimmt das so?' : 'Selbst eintragen')}
        {url && <img src={url} alt="Deine Mahlzeit" className="foto h-60" />}
        {ai.error && <AnalyzeProblem error={ai.error} onRetry={() => void ai.run({ bild: foto, text })} />}
        <MealEditor draft={draft} onChange={(d) => { setDraft(d); setFehler(''); }} frage={frage && (
          <Notice>
            <p className="mb-2 font-medium">{frage.frage}</p>
            <div className="flex flex-wrap items-center gap-2">
              {frage.antworten.map((a) => (
                <button key={a} className="min-h-11 rounded-full bg-white px-4 font-medium" onClick={() => { const t = `${text.trim()}${text.trim() ? '\n' : ''}${frage.frage} ${a}`; setText(t); void ai.run({ bild: foto, text: t }); }}>{a}</button>
              ))}
              <button className="min-h-11 px-2 underline underline-offset-4" onClick={() => setFrage(null)}>Überspringen</button>
            </div>
          </Notice>
        )} />
        <p role="alert" className="text-eiweiss empty:hidden">{fehler}</p>
        <BottomBar><button className="knopf haupt flex-1" disabled={saving} onClick={save}>Eintragen</button></BottomBar>
      </div>
    );

  return (
    <div className="grid gap-5">
      {head(foto ? 'Foto auswerten' : 'Mahlzeit eintragen')}
      {day !== dayKey() && <p className="text-leise">Für {dayName(day)}</p>}
      {url ? (
        <div className="relative"><img src={url} alt="Deine Mahlzeit" className="max-h-[45dvh] w-full rounded-3xl object-cover" /><button className="icon absolute top-2 right-2 bg-white" aria-label="Foto entfernen" onClick={() => setFoto(undefined)}><X size={20} /></button></div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <label className="knopf haupt cursor-pointer px-3"><Camera size={20} aria-hidden />Kamera<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void take(e.target.files?.[0])} /></label>
          <label className="knopf neben cursor-pointer px-3"><ImageIcon size={20} aria-hidden />Galerie<input type="file" accept="image/*" className="sr-only" onChange={(e) => void take(e.target.files?.[0])} /></label>
        </div>
      )}
      <div>
        <label htmlFor="text" className="mb-1.5 block font-medium">{foto ? 'Was man nicht sieht (freiwillig)' : 'Oder beschreib es'}</label>
        <textarea id="text" className="feld min-h-24" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder={foto ? 'z. B. 1 EL Öl, 200 g Nudeln, light' : 'z. B. 2 Scheiben Vollkornbrot mit Käse'} />
      </div>
      <p role="alert" className="text-eiweiss empty:hidden">{fehler}</p>
      {ai.error && <AnalyzeProblem error={ai.error} onRetry={() => void ai.run({ bild: foto, text })} />}
      {(foto || text.trim()) && ai.error?.code !== 'zugangscode' && <button className="knopf haupt" onClick={() => void ai.run({ bild: foto, text })}>{ai.error ? 'Noch einmal versuchen' : 'Auswerten'}</button>}
      {foto && ai.error && <button className="knopf neben" onClick={() => void store({ offen: true })}>Foto merken, später auswerten</button>}
      <button className="knopf neben" onClick={() => { setFehler(''); setDraft({ titel: '', slot: slotFor(), items: [emptyItem()] }); }}><PencilLine size={20} aria-hidden />Nährwerte selbst eingeben</button>
      {!foto && !!recent?.length && (
        <section className="grid gap-2">
          <H2>Noch einmal essen</H2>
          <ul>
            {recent.map((m) => (
              <li key={m.id} className="border-linie not-first:border-t">
                <button className="flex min-h-14 w-full items-center justify-between gap-3 text-left" onClick={async () => { await repeatMeal(m, day, slotFor()); toast({ text: 'Eingetragen' }); back(); }}>
                  <span className="line-clamp-2 font-medium">{m.titel}</span><span className="whitespace-nowrap text-leise tabular-nums">{n0(sumItems(m.items).kcal)} kcal</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
