import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnalyzeProblem, toItems, useAnalyzer } from '../components/Analyzer';
import { BottomBar, draftError, MealEditor, type Draft } from '../components/MealEditor';
import { Title, useBlobUrl } from '../components/ui';
import { db, deleteMeal, saveMeal } from '../lib/db';
import { go } from '../lib/route';
import { toast } from '../lib/toast';

export function EditMeal({ id }: { id: string }) {
  const meal = useLiveQuery(async () => (await db.meals.get(id)) ?? null, [id]);
  const photo = useLiveQuery(() => db.photos.get(id), [id]);
  const url = useBlobUrl(photo?.blob);
  const [draft, setDraft] = useState<Draft>();
  const [fehler, setFehler] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => { if (meal && !draft) setDraft({ titel: meal.titel, slot: meal.slot, items: meal.items }); }, [meal]);
  const ai = useAnalyzer((a) => setDraft((d) => ({ titel: a.titel, slot: d!.slot, items: toItems(a) })));
  if (meal === undefined || done) return null;
  if (!meal) return <div className="grid gap-4"><Title>Diese Mahlzeit gibt es nicht mehr</Title><a className="knopf haupt" href="#/heute">Zum Tagebuch</a></div>;
  const back = () => go(`heute/${meal.datum}`, true);
  const wait = meal.offen && !draft?.items.length;
  return (
    <div className="grid gap-4">
      <header className="flex items-center justify-between gap-2"><Title>{wait ? 'Noch auswerten' : 'Mahlzeit ändern'}</Title><button className="icon -mr-2" aria-label="Schließen" onClick={back}><X /></button></header>
      {url && <img src={url} alt="Deine Mahlzeit" className={`w-full rounded-[18px] object-cover ${wait ? 'max-h-[50dvh]' : 'h-44'}`} />}
      {ai.error && <AnalyzeProblem error={ai.error} onRetry={() => void ai.run({ bild: photo?.blob, text: meal.hinweis })} />}
      {wait ? (
        <button className="knopf haupt" disabled={ai.busy || !photo} onClick={() => void ai.run({ bild: photo?.blob, text: meal.hinweis })}>{ai.busy ? 'Wird ausgewertet' : 'Jetzt auswerten'}</button>
      ) : draft && <MealEditor draft={draft} onChange={(d) => { setDraft(d); setFehler(''); }} />}
      <p role="alert" className="text-eiweiss empty:hidden">{fehler}</p>
      <BottomBar>
        <button className="knopf neben" aria-label="Mahlzeit löschen" onClick={async () => { setDone(true); const undo = await deleteMeal(id); toast({ text: 'Gelöscht', aktion: { label: 'Rückgängig', run: undo } }); back(); }}><Trash2 size={20} />{wait && 'Löschen'}</button>
        {!wait && <button className="knopf haupt flex-1" onClick={async () => { const e = draftError(draft!); if (e) return setFehler(e); await saveMeal({ ...meal, ...draft!, titel: draft!.titel.trim() || draft!.items[0]!.name, offen: false }); toast({ text: 'Gespeichert' }); back(); }}>Speichern</button>}
      </BottomBar>
    </div>
  );
}
