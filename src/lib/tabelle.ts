import { liveQuery } from 'dexie';
import { useSyncExternalStore } from 'react';
import type { TabellenAnfrage, TabellenAngaben, TabellenTag } from '../../shared/tabelle';
import { AnalyzeError, ruf } from './analyze';
import { db, patchSettings, type Meal, type Settings } from './db';
import { dayKey } from './dates';
import { uid } from './format';
import { getraenkeKcal, getraenkeText } from './getraenke';
import { profileErrors, sumItems, targetFor, type Profile, type Target } from './nutrition';

const r1 = (n: number) => Math.round(n * 10) / 10;
const TAGE_PRO_PAKET = 31;

/** Alle Tage mit ausgewerteten Mahlzeiten, so wie sie in der Tabelle stehen sollen. */
export function tabellenTage(meals: Meal[], voll: Iterable<string>, targets: Target[]): TabellenTag[] {
  const markiert = new Set(voll), offen = new Set<string>(), by = new Map<string, Meal[]>();
  for (const m of meals) {
    if (m.offen) offen.add(m.datum);
    else by.set(m.datum, [...(by.get(m.datum) ?? []), m]);
  }
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([datum, liste]) => ({
    datum,
    vollstaendig: markiert.has(datum) && !offen.has(datum),
    ziel_kcal: targetFor(datum, targets)?.kcal ?? null,
    mahlzeiten: liste.sort((a, b) => a.zeit - b.zeit).map((m) => {
      const s = sumItems(m.items);
      return {
        id: m.id, slot: m.slot, titel: m.titel.slice(0, 120), kcal: r1(s.kcal), eiweiss: r1(s.eiweiss), kohlenhydrate: r1(s.kohlenhydrate), fett: r1(s.fett),
        getraenke: getraenkeText(m.items).slice(0, 400), getraenke_kcal: r1(getraenkeKcal(m.items)),
      };
    }),
  }));
}

type Paket = Extract<TabellenAnfrage, { aktion: 'speichern' }>;
/** Vergleicht mit dem zuletzt übertragenen Stand und packt nur, was sich geändert hat. */
async function naechstesPaket(s: Settings): Promise<{ paket: Paket; stand: { was: string; stand: string | null }[] } | null> {
  const alt = new Map((await db.uebertragen.toArray()).map((u) => [u.was, u.stand]));
  const targets = await db.targets.toArray();
  const tage = new Map(tabellenTage(await db.meals.toArray(), (await db.volleTage.toArray()).map((t) => t.datum), targets).map((t) => [`t:${t.datum}`, t]));
  const kilos = new Map((await db.weights.toArray()).map((w) => [`g:${w.datum}`, { datum: w.datum, kg: w.kg as number | null }]));
  // Was einmal übertragen wurde und hier fehlt, hat die Person gelöscht.
  for (const was of alt.keys()) {
    const datum = was.slice(2);
    if (was.startsWith('t:') && !tage.has(was)) tage.set(was, { datum, vollstaendig: false, ziel_kcal: null, mahlzeiten: [] });
    if (was.startsWith('g:') && !kilos.has(was)) kilos.set(was, { datum, kg: null });
  }
  const neu = <T,>(m: Map<string, T>, max: number) => [...m].filter(([was, x]) => alt.get(was) !== JSON.stringify(x)).slice(0, max);
  const t = neu(tage, TAGE_PRO_PAKET), g = neu(kilos, 400);
  const ziel = targetFor(dayKey(), targets), p = s.profil;
  const angaben: TabellenAngaben | undefined = p && ziel && { geschlecht: p.geschlecht, alter: p.alter, groesse: p.groesse, zielgewicht: p.zielgewicht, aktivitaet: p.aktivitaet, tempo: p.tempo, tagesziel: ziel.kcal };
  const a = angaben && alt.get('angaben') !== JSON.stringify(angaben) ? angaben : undefined;
  if (!t.length && !g.length && !a) return null;
  return {
    paket: { aktion: 'speichern', geraet: s.geraet!, ...(t.length && { tage: t.map(([, x]) => x) }), ...(g.length && { gewicht: g.map(([, x]) => x) }), ...(a && { angaben: a }) },
    stand: [
      ...t.map(([was, x]) => ({ was, stand: x.mahlzeiten.length ? JSON.stringify(x) : null })),
      ...g.map(([was, x]) => ({ was, stand: x.kg === null ? null : JSON.stringify(x) })),
      ...(a ? [{ was: 'angaben', stand: JSON.stringify(a) }] : []),
    ],
  };
}

/* ---------- Zustand für die Anzeige ---------- */
export interface Zustand { laeuft: boolean; fehler: string }
let zustand: Zustand = { laeuft: false, fehler: '' };
const subs = new Set<() => void>();
const setze = (z: Zustand) => { zustand = z; subs.forEach((f) => f()); };
export const useTabelle = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => zustand);

/* ---------- Übertragen ---------- */
let laufend: Promise<void> | null = null;
let nochmal = false;
/** Es läuft immer nur eine Übertragung. Kommt währenddessen etwas dazu, folgt direkt noch eine. */
export function uebertrage(): Promise<void> {
  if (laufend) { nochmal = true; return laufend; }
  return (laufend = (async () => {
    try {
      do { nochmal = false; await alles(); } while (nochmal);
      setze({ laeuft: false, fehler: '' });
    } catch (e) {
      // Ohne Netz ist nichts kaputt: Es geht beim nächsten Anlass weiter.
      const offline = e instanceof AnalyzeError && e.code === 'offline';
      setze({ laeuft: false, fehler: offline ? 'Gerade ohne Verbindung. Es geht von selbst weiter, sobald du wieder online bist.' : e instanceof AnalyzeError ? e.message : 'Die Übertragung hat nicht geklappt.' });
    } finally { laufend = null; }
  })());
}
async function alles() {
  for (;;) {
    const s = await db.settings.get('ich');
    if (!s?.tabelle || !s.geraet) return;
    if (!s.code) throw new AnalyzeError('zugangscode', 'Gib oben zuerst deinen Zugangscode ein.');
    const n = await naechstesPaket(s);
    if (!n) return;
    setze({ laeuft: true, fehler: '' });
    await ruf('/api/tabelle', n.paket, s.code);
    const gueltig = await db.transaction('rw', db.settings, db.uebertragen, async () => {
      // Wurde inzwischen gelöscht, eingespielt oder abgeschaltet, gehört die Antwort zu einem alten Stand.
      const jetzt = await db.settings.get('ich');
      if (!jetzt?.tabelle || jetzt.geraet !== s.geraet) return false;
      for (const x of n.stand) await (x.stand === null ? db.uebertragen.delete(x.was) : db.uebertragen.put({ was: x.was, stand: x.stand }));
      await patchSettings({ uebertragenAm: Date.now() });
      return true;
    });
    if (!gueltig) return;
  }
}

export const schalteTabelle = async (an: boolean) => {
  await patchSettings({ tabelle: an, geraet: (await db.settings.get('ich'))?.geraet ?? uid() });
  if (an) await uebertrage(); else setze({ laeuft: false, fehler: '' });
};

/** Überträgt nach jeder Änderung, beim Start, bei neuer Verbindung und wenn die App wieder sichtbar wird. */
export function beobachte(warten = 2000) {
  let timer: ReturnType<typeof setTimeout>;
  const bald = () => { clearTimeout(timer); timer = setTimeout(() => void uebertrage(), warten); };
  const sicht = () => { if (document.visibilityState === 'visible') bald(); };
  const abo = liveQuery(async () => {
    const s = await db.settings.get('ich');
    if (!s?.tabelle) return null;
    return Promise.all([db.meals.toArray(), db.weights.toArray(), db.volleTage.toArray(), db.targets.toArray()]);
  }).subscribe({ next: (x) => { if (x) bald(); }, error: () => {} });
  addEventListener('online', bald);
  document.addEventListener('visibilitychange', sicht);
  return () => { clearTimeout(timer); abo.unsubscribe(); removeEventListener('online', bald); document.removeEventListener('visibilitychange', sicht); };
}

/** Holt bekannte Angaben aus der Tabelle. Werte, die nicht ins Formular passen, bleiben weg. */
export async function ladeAngaben(): Promise<Partial<Profile>> {
  const code = (await db.settings.get('ich'))?.code;
  if (!code) throw new AnalyzeError('zugangscode', 'Dafür fehlt noch dein Zugangscode.');
  const a = ((await ruf('/api/tabelle', { aktion: 'ziele' }, code)).angaben ?? {}) as Record<string, unknown>;
  const out: Partial<Profile> = {};
  if (a.geschlecht === 'm' || a.geschlecht === 'w' || a.geschlecht === 'x') out.geschlecht = a.geschlecht;
  for (const k of ['alter', 'groesse', 'gewicht', 'zielgewicht'] as const) if (typeof a[k] === 'number' && a[k] > 0) out[k] = a[k];
  if (([1.4, 1.55, 1.7, 1.85] as unknown[]).includes(a.aktivitaet)) out.aktivitaet = a.aktivitaet as Profile['aktivitaet'];
  if (([0, 0.25, 0.5] as unknown[]).includes(a.tempo)) out.tempo = a.tempo as Profile['tempo'];
  // Unmögliche Werte lieber neu fragen. Fehlende Felder melden hier ebenfalls Fehler, das ändert nichts.
  const err = profileErrors(out);
  for (const k of Object.keys(err) as (keyof Profile)[]) delete out[k];
  return out;
}
