import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { CodeForm } from '../components/Analyzer';
import { H2, MacroBars, NumField, Title } from '../components/ui';
import { deliver, exportBackup, exportCsv, importBackup } from '../lib/backup';
import { dayKey } from '../lib/dates';
import { db, FOTO_TAGE, saveProfile } from '../lib/db';
import { n0 } from '../lib/format';
import { kcalFloor, targetFor, type Profile } from '../lib/nutrition';
import { schalteTabelle, uebertrage, useTabelle } from '../lib/tabelle';
import { toast } from '../lib/toast';
import { PlanView, ProfileForm } from './Onboarding';

function Tabelle({ an, code, am }: { an: boolean; code: boolean; am?: number }) {
  const { laeuft, fehler } = useTabelle();
  return (
    <section className="karte grid gap-3">
      <H2>Google-Tabelle</H2>
      <label className={`flex min-h-14 items-center justify-between gap-4 ${code || an ? 'cursor-pointer' : ''}`}>
        <span><span className="block font-semibold">Automatisch übertragen</span><span className="text-sm text-leise">{code || an ? 'In deine private Tabelle, damit dein Tageskompass sie auswerten kann.' : 'Speichere zuerst oben deinen Zugangscode.'}</span></span>
        <input type="checkbox" role="switch" aria-label="Automatisch in die Google-Tabelle übertragen" className="schalter" disabled={!code && !an} checked={an} onChange={(e) => void schalteTabelle(e.target.checked)} />
      </label>
      {an && (
        <>
          <p role="status" className={fehler ? 'text-eiweiss' : 'text-leise'}>{laeuft ? 'Wird übertragen' : fehler || (am ? `Zuletzt übertragen: ${new Date(am).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : 'Noch nichts übertragen')}</p>
          {fehler && !laeuft && <button className="knopf neben" onClick={() => void uebertrage()}>Noch einmal versuchen</button>}
        </>
      )}
      <p className="text-sm text-leise">Übertragen werden Mahlzeiten mit Nährwerten, Getränke, Gewicht und deine Zielangaben über den Server an Google. Fotos und Zutaten nicht. Das geht nur, solange die App offen ist.</p>
    </section>
  );
}

export function ProfileScreen() {
  const settings = useLiveQuery(() => db.settings.get('ich'), []);
  const targets = useLiveQuery(() => db.targets.toArray(), []);
  const last = useLiveQuery(() => db.weights.orderBy('datum').last(), []);
  const [mode, setMode] = useState<'' | 'profil' | 'kcal' | 'code'>('');
  const [neu, setNeu] = useState<Profile>();
  const [kcal, setKcal] = useState<number>();
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const [sicher, setSicher] = useState<boolean>();
  useEffect(() => { void navigator.storage?.persisted?.().then(setSicher); }, []);
  const p = settings?.profil;
  const ziel = targets && targetFor(dayKey(), targets);
  if (!p || !ziel) return null;
  const close = () => { setMode(''); setNeu(undefined); setErr(''); };

  if (mode === 'profil')
    return (
      <div className="grid gap-5">
        <Title>{neu ? 'Neues Tagesziel' : 'Ziel neu berechnen'}</Title>
        {neu ? <><PlanView p={neu} /><button className="knopf haupt" onClick={async () => { await saveProfile(neu); toast({ text: 'Tagesziel gespeichert' }); close(); }}>Übernehmen</button></>
          : <ProfileForm start={{ ...p, gewicht: last?.kg ?? p.gewicht }} onDone={(x) => { setNeu(x); scrollTo(0, 0); }} submit="Ziel berechnen" />}
        <button className="knopf neben" onClick={close}>Abbrechen</button>
      </div>
    );

  return (
    <div className="grid gap-5">
      <Title>Ziel und Daten</Title>
      <section className="karte grid gap-4">
        <p><span className="font-zahl text-5xl font-extrabold tracking-tight">{n0(ziel.kcal)}</span> <span className="text-leise">kcal am Tag</span></p>
        <MacroBars ist={ziel} />
        {mode === 'kcal' ? (
          <form noValidate className="grid gap-3" onSubmit={async (e) => {
            e.preventDefault();
            const min = kcalFloor(p);
            if (kcal === undefined || kcal < min || kcal > 6000) return setErr(`Zwischen ${n0(min)} und 6.000 kcal. Weniger als dein Grundumsatz ist auf Dauer nicht sinnvoll.`);
            await saveProfile(p, Math.round(kcal));
            toast({ text: 'Tagesziel gespeichert' });
            close();
          }}>
            <NumField label="Tagesziel" unit="kcal" value={kcal} onValue={(v) => { setKcal(v); setErr(''); }} error={err || undefined} />
            <div className="grid grid-cols-2 gap-2"><button className="knopf haupt">Speichern</button><button type="button" className="knopf neben" onClick={close}>Abbrechen</button></div>
          </form>
        ) : (
          <div className="grid gap-2">
            <button className="knopf neben" onClick={() => setMode('profil')}>Neu berechnen</button>
            <button className="knopf neben" onClick={() => { setKcal(ziel.kcal); setMode('kcal'); }}>Selbst festlegen</button>
          </div>
        )}
      </section>

      <section className="karte grid gap-3">
        <H2>Foto-Auswertung</H2>
        {settings.code && mode !== 'code'
          ? <><p className="text-leise">Zugangscode ist gespeichert.</p><button className="knopf neben" onClick={() => setMode('code')}>Code ändern</button></>
          : <CodeForm onSaved={() => { toast({ text: 'Zugangscode gespeichert' }); close(); }} />}
        <p className="text-sm text-leise">Fotos und Beschreibungen gehen zur Auswertung an OpenAI, ohne Aufnahmeort und ohne dein Profil. Fotos allein treffen Mengen nur grob. Bei kalorienreichen Dingen wie Öl, Nüssen oder Käse lohnt sich die Küchenwaage.</p>
      </section>

      <Tabelle an={!!settings.tabelle} code={!!settings.code} am={settings.uebertragenAm} />

      <section className="karte grid gap-2">
        <H2>Sicherung</H2>
        <p className="text-leise">{settings.tabelle ? 'Die Google-Tabelle ersetzt keine Sicherung: Fotos und Zutaten liegen nur auf diesem Handy.' : 'Deine Daten liegen nur auf diesem Handy.'} Sichere sie ab und zu, zum Beispiel vor einem Gerätewechsel.{sicher === false && ' Dein Browser hat den Speicher noch nicht dauerhaft zugesagt, das macht die Sicherung wichtiger.'}</p>
        <button className="knopf neben" onClick={async () => deliver(`kalorien-tracker-${dayKey()}.json`, await exportBackup(), 'application/json')}>Alles sichern</button>
        <button className="knopf neben" onClick={async () => deliver(`kalorien-tracker-${dayKey()}.csv`, await exportCsv(), 'text/csv;charset=utf-8')}>Tabelle für Excel</button>
        <label className="knopf neben cursor-pointer">Sicherung einspielen<input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
          const el = e.target, f = el.files?.[0];
          if (!f) return;
          setErr('');
          try { toast({ text: `${await importBackup(await f.text())} Mahlzeiten eingespielt` }); } catch (x) { setErr((x as Error).message); }
          el.value = '';
        }} /></label>
        <p className="text-sm text-leise">Einspielen ersetzt alles, was gerade in der App steht. Um Platz zu sparen, löscht die App Fotos nach {FOTO_TAGE} Tagen, Mahlzeiten und Werte bleiben. Willst du Fotos länger behalten, sichere sie vorher.</p>
        {mode !== 'kcal' && <p role="alert" className="text-eiweiss empty:hidden">{err}</p>}
      </section>

      {del ? (
        <section className="karte grid gap-3">
          <p>Wirklich alles löschen? Mahlzeiten, Fotos, Gewicht und Ziel sind dann weg.{settings.tabelle && ' In der Google-Tabelle bleibt stehen, was schon übertragen ist.'}</p>
          <button className="knopf bg-eiweiss text-white" onClick={async () => { await Promise.all([db.meals.clear(), db.photos.clear(), db.weights.clear(), db.targets.clear(), db.volleTage.clear(), db.uebertragen.clear(), db.settings.clear()]); location.hash = '#/heute'; }}>Alles löschen</button>
          <button className="knopf neben" onClick={() => setDel(false)}>Behalten</button>
        </section>
      ) : <button className="knopf text-eiweiss" onClick={() => setDel(true)}>Alle Daten löschen</button>}
    </div>
  );
}
