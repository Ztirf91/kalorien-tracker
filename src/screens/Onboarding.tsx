import { useState } from 'react';
import { Choice, MacroBars, Notice, NumField, Title } from '../components/ui';
import { Teller } from '../components/Teller';
import { saveProfile } from '../lib/db';
import { n0 } from '../lib/format';
import { plan, profileErrors, type Profile } from '../lib/nutrition';

export const AKTIV = [
  { value: 1.4 as const, label: 'Fast nur sitzend', sub: 'Büro, wenig Bewegung' },
  { value: 1.55 as const, label: 'Etwas aktiv', sub: 'Sitzend, dazu Wege oder 1 bis 2 Mal Sport' },
  { value: 1.7 as const, label: 'Aktiv', sub: 'Viel auf den Beinen oder 3 bis 5 Mal Sport' },
  { value: 1.85 as const, label: 'Sehr aktiv', sub: 'Körperliche Arbeit oder täglich Training' },
];

export function ProfileForm({ start, onDone, submit }: { start: Partial<Profile>; onDone: (p: Profile) => void; submit: string }) {
  const [p, setP] = useState<Partial<Profile>>(start);
  const [tried, setTried] = useState(false);
  const [fehlt, setFehlt] = useState('');
  const set = (patch: Partial<Profile>) => { setP((o) => ({ ...o, ...patch })); setFehlt(''); };
  const err = profileErrors(p);
  const e = tried ? err : {};
  return (
    <form noValidate className="grid gap-5" onSubmit={(ev) => {
      ev.preventDefault();
      setTried(true);
      if (!p.geschlecht || !p.aktivitaet || p.tempo === undefined) return setFehlt('Wähl bei jeder Frage eine Antwort aus.');
      if (Object.keys(err).length) return setFehlt('Prüf die markierten Felder.');
      onDone({ ...p, zielgewicht: p.tempo === 0 ? p.gewicht : p.zielgewicht } as Profile);
    }}>
      <Choice label="Geschlecht für die Umsatzformel" value={p.geschlecht} onChange={(geschlecht) => set({ geschlecht })} options={[{ value: 'm', label: 'Männlich' }, { value: 'w', label: 'Weiblich' }, { value: 'x', label: 'Mittelwert nehmen' }]} />
      <div className="grid grid-cols-2 gap-3">
        <NumField label="Alter" value={p.alter} onValue={(alter) => set({ alter })} error={e.alter} />
        <NumField label="Größe" unit="cm" value={p.groesse} onValue={(groesse) => set({ groesse })} error={e.groesse} />
      </div>
      <NumField label="Gewicht heute" unit="kg" value={p.gewicht} onValue={(gewicht) => set({ gewicht })} error={e.gewicht} />
      <Choice label="Wie viel bewegst du dich?" value={p.aktivitaet} onChange={(aktivitaet) => set({ aktivitaet })} options={AKTIV} />
      <Choice label="Tempo" value={p.tempo} onChange={(tempo) => set({ tempo })} options={[
        { value: 0.25, label: 'Sanft abnehmen', sub: 'Etwa 250 g pro Woche' },
        { value: 0.5, label: 'Zügig abnehmen', sub: 'Etwa 500 g pro Woche' },
        { value: 0, label: 'Gewicht halten' },
      ]} />
      {p.tempo !== 0 && <NumField label="Zielgewicht" unit="kg" value={p.zielgewicht} onValue={(zielgewicht) => set({ zielgewicht })} error={e.zielgewicht} />}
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

export function Onboarding() {
  const [p, setP] = useState<Profile>();
  if (p)
    return (
      <div className="grid gap-5">
        <Title>Dein Tagesziel</Title>
        <PlanView p={p} />
        <p className="text-leise">Die Formel kann um einige hundert Kalorien danebenliegen. Nach drei bis vier Wochen rechnet die App mit deinen echten Daten nach. Wenn du schwanger bist, stillst, eine Erkrankung oder eine Essstörung hast, klär ein Kalorienziel bitte vorher ärztlich ab.</p>
        <button className="knopf haupt" onClick={() => { void navigator.storage?.persist?.(); void saveProfile(p); }}>Loslegen</button>
        <button className="knopf neben" onClick={() => setP(undefined)}>Angaben ändern</button>
      </div>
    );
  return (
    <div className="grid gap-5">
      <Title unter={<><p className="mt-3 max-w-72 text-leise">Ein paar Angaben für dein Tagesziel. Sie bleiben auf diesem Gerät.</p><div className="relative -mb-6 mr-[calc(50%-50vw)] h-44 overflow-hidden"><Teller malt makros={{ kcal: 0, eiweiss: 30, kohlenhydrate: 45, fett: 15 }} className="absolute top-2 left-24 w-[26rem] max-w-none" /></div></>}>Essen fotografieren, Makros sehen</Title>
      <ProfileForm start={{}} onDone={(x) => { setP(x); scrollTo(0, 0); }} submit="Ziel berechnen" />
    </div>
  );
}
