import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { CodeForm } from '../components/Analyzer';
import { Choice, MacroBars, Notice, NumField, Title } from '../components/ui';
import { Teller } from '../components/Teller';
import { db, saveProfile } from '../lib/db';
import { n0 } from '../lib/format';
import { plan, profileErrors, type Profile } from '../lib/nutrition';
import { ladeAngaben } from '../lib/tabelle';

export const AKTIV = [
  { value: 1.4 as const, label: 'Fast nur sitzend', sub: 'Büro, wenig Bewegung' },
  { value: 1.55 as const, label: 'Etwas aktiv', sub: 'Sitzend, dazu Wege oder 1 bis 2 Mal Sport' },
  { value: 1.7 as const, label: 'Aktiv', sub: 'Viel auf den Beinen oder 3 bis 5 Mal Sport' },
  { value: 1.85 as const, label: 'Sehr aktiv', sub: 'Körperliche Arbeit oder täglich Training' },
];

const TEMPO = [
  { value: 0.25 as const, label: 'Sanft abnehmen', sub: 'Etwa 250 g pro Woche' },
  { value: 0.5 as const, label: 'Zügig abnehmen', sub: 'Etwa 500 g pro Woche' },
  { value: 0 as const, label: 'Gewicht halten' },
];
const kg = (n: number) => `${n.toLocaleString('de-DE')} kg`;

/** Mit nurFehlende stehen bekannte Angaben als Zeile oben, gefragt wird nur der Rest. */
export function ProfileForm({ start, onDone, submit, nurFehlende = false }: { start: Partial<Profile>; onDone: (p: Profile) => void; submit: string; nurFehlende?: boolean }) {
  const [p, setP] = useState<Partial<Profile>>(start);
  const [tried, setTried] = useState(false);
  const [fehlt, setFehlt] = useState('');
  const [kurz, setKurz] = useState(nurFehlende);
  // Das Gewicht von heute kann die Tabelle nicht wissen, deshalb steht das Feld immer da.
  const zeig = (k: keyof Profile) => !kurz || k === 'gewicht' || start[k] === undefined;
  const bekannt = [start.geschlecht && { m: 'männlich', w: 'weiblich', x: 'Mittelwert' }[start.geschlecht], start.alter && `${start.alter} Jahre`, start.groesse && `${start.groesse} cm`, AKTIV.find((a) => a.value === start.aktivitaet)?.label, TEMPO.find((t) => t.value === start.tempo)?.label, start.tempo !== 0 && start.zielgewicht && `Ziel ${kg(start.zielgewicht)}`].filter(Boolean);
  const set = (patch: Partial<Profile>) => { setP((o) => ({ ...o, ...patch })); setFehlt(''); };
  const err = profileErrors(p);
  const e = tried ? err : {};
  return (
    <form noValidate className="grid gap-5" onSubmit={(ev) => {
      ev.preventDefault();
      setTried(true);
      if (!p.geschlecht || !p.aktivitaet || p.tempo === undefined) return setFehlt('Wähl bei jeder Frage eine Antwort aus.');
      if (Object.keys(err).length) { if ((Object.keys(err) as (keyof Profile)[]).some((k) => !zeig(k))) setKurz(false); return setFehlt('Prüf die markierten Felder.'); }
      onDone({ ...p, zielgewicht: p.tempo === 0 ? p.gewicht : p.zielgewicht } as Profile);
    }}>
      {kurz && bekannt.length > 0 && <div className="karte grid gap-3"><p><b className="font-semibold">Schon bekannt:</b> {bekannt.join(', ')}</p><button type="button" className="knopf neben" onClick={() => setKurz(false)}>Alle Angaben ändern</button></div>}
      {zeig('geschlecht') && <Choice label="Geschlecht für die Umsatzformel" value={p.geschlecht} onChange={(geschlecht) => set({ geschlecht })} options={[{ value: 'm', label: 'Männlich' }, { value: 'w', label: 'Weiblich' }, { value: 'x', label: 'Mittelwert nehmen' }]} />}
      {(zeig('alter') || zeig('groesse')) && <div className="grid grid-cols-2 gap-3">
        {zeig('alter') && <NumField label="Alter" value={p.alter} onValue={(alter) => set({ alter })} error={e.alter} />}
        {zeig('groesse') && <NumField label="Größe" unit="cm" value={p.groesse} onValue={(groesse) => set({ groesse })} error={e.groesse} />}
      </div>}
      {zeig('gewicht') && <NumField label="Gewicht heute" unit="kg" value={p.gewicht} onValue={(gewicht) => set({ gewicht })} error={e.gewicht} />}
      {zeig('aktivitaet') && <Choice label="Wie viel bewegst du dich?" value={p.aktivitaet} onChange={(aktivitaet) => set({ aktivitaet })} options={AKTIV} />}
      {zeig('tempo') && <Choice label="Tempo" value={p.tempo} onChange={(tempo) => set({ tempo })} options={TEMPO} />}
      {p.tempo !== 0 && zeig('zielgewicht') && <NumField label="Zielgewicht" unit="kg" value={p.zielgewicht} onValue={(zielgewicht) => set({ zielgewicht })} error={e.zielgewicht} />}
      <p aria-live="polite" className="text-eiweiss empty:hidden">{fehlt}</p>
      <button className="knopf haupt">{submit}</button>
    </form>
  );
}

export function PlanView({ p }: { p: Profile }) {
  const z = plan(p);
  return (
    <div className="grid gap-4">
      <div className="karte grid gap-4">
        <p><span className="font-zahl text-6xl font-extrabold tracking-tight">{n0(z.kcal)}</span> <span className="text-leise">kcal am Tag</span></p>
        <MacroBars ist={z} />
        <p className="text-leise">Dein geschätzter Verbrauch liegt bei {n0(z.bedarf)} kcal.{z.tempo > 0.05 && ` Das Ziel spart ${n0(z.bedarf - z.kcal)} kcal am Tag, das sind rund ${n0(Math.round(z.tempo * 20) * 50)} g pro Woche.`}{z.wochen && ` ${p.zielgewicht.toLocaleString('de-DE')} kg wären in etwa ${z.wochen} Wochen erreicht.`}</p>
      </div>
      {z.gebremst && <Notice>Das gewählte Tempo hätte dein Ziel unter eine sinnvolle Untergrenze gedrückt. Ich habe es deshalb gebremst.</Notice>}
    </div>
  );
}

/** Übernimmt Angaben, die schon in der Google-Tabelle stehen, statt sie noch einmal abzufragen. */
function AusTabelle({ onDa }: { onDa: (p: Partial<Profile>) => void }) {
  const code = useLiveQuery(async () => !!(await db.settings.get('ich'))?.code, []);
  const [auf, setAuf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const lade = async () => {
    setBusy(true);
    setMsg('');
    try {
      const a = await ladeAngaben();
      if (Object.keys(a).length) onDa(a); else setMsg('In der Tabelle stehen noch keine Angaben. Füll sie hier aus.');
    } catch (x) { setMsg((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-3">
      {auf && !code ? <div className="karte"><CodeForm onSaved={() => void lade()} label="Speichern und laden" /></div>
        : <button className="knopf neben" disabled={busy} onClick={() => (code ? void lade() : setAuf(true))}>{busy ? 'Wird geladen' : 'Aus meiner Google-Tabelle laden'}</button>}
      <p role="alert" className="text-eiweiss empty:hidden">{msg}</p>
    </div>
  );
}

export function Onboarding() {
  const [bekannt, setBekannt] = useState<{ werte: Partial<Profile>; kurz: boolean }>();
  const [p, setP] = useState<Profile>();
  if (p)
    return (
      <div className="grid gap-5">
        <Title>Dein Tagesziel</Title>
        <PlanView p={p} />
        <p className="text-leise">Die Formel kann um einige hundert Kalorien danebenliegen. Nach drei bis vier Wochen rechnet die App mit deinen echten Daten nach. Wenn du schwanger bist, stillst, eine Erkrankung oder eine Essstörung hast, klär ein Kalorienziel bitte vorher ärztlich ab.</p>
        <button className="knopf haupt" onClick={() => { void navigator.storage?.persist?.(); void saveProfile(p); }}>Loslegen</button>
        <button className="knopf neben" onClick={() => { setBekannt({ werte: p, kurz: false }); setP(undefined); }}>Angaben ändern</button>
      </div>
    );
  return (
    <div className="grid gap-5">
      <Title unter={<><p className="mt-3 max-w-72 text-leise">Ein paar Angaben für dein Tagesziel. Sie bleiben auf diesem Gerät, solange du keine Übertragung einschaltest.</p><div className="relative -mb-6 mr-[calc(50%-50vw)] h-44 overflow-hidden"><Teller malt makros={{ kcal: 0, eiweiss: 30, kohlenhydrate: 45, fett: 15 }} className="absolute top-2 left-24 w-[26rem] max-w-none" /></div></>}>Essen fotografieren, Makros sehen</Title>
      {!bekannt && <AusTabelle onDa={(werte) => setBekannt({ werte, kurz: true })} />}
      <ProfileForm key={bekannt ? 'bekannt' : 'leer'} start={bekannt?.werte ?? {}} nurFehlende={!!bekannt?.kurz} onDone={(x) => { setP(x); scrollTo(0, 0); }} submit="Ziel berechnen" />
    </div>
  );
}
