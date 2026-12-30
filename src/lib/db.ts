import Dexie, { type EntityTable } from 'dexie';
import { dayKey } from './dates';
import { macrosFor, plan, type Item, type Profile, type Slot, type Target, type Totals, type Weight } from './nutrition';
import { uid } from './format';

export interface Meal {
  id: string;
  datum: string;
  zeit: number;
  slot: Slot;
  titel: string;
  items: Item[];
  quelle: 'foto' | 'text' | 'manuell' | 'wiederholt';
  /** Foto gemerkt, aber noch nicht ausgewertet (z. B. ohne Netz) */
  offen?: boolean;
  hinweis?: string;
  hatFoto?: boolean;
}
/** Ein Eintrag heißt: Die Person hat den Tag selbst als vollständig markiert. */
export interface VollerTag { datum: string }
export interface Photo { id: string; blob: Blob }
/** Zuletzt in die Google-Tabelle übertragener Stand, damit nur Änderungen gesendet werden. */
export interface Uebertragen { was: string; stand: string }
export interface Settings { id: 'ich'; profil?: Profile; code?: string; tabelle?: boolean; geraet?: string; uebertragenAm?: number }

// Früherer Name der App. Nie ändern, sonst sind alle Einträge auf den Geräten unerreichbar.
export const db = new Dexie('tellerblick') as Dexie & {
  meals: EntityTable<Meal, 'id'>;
  photos: EntityTable<Photo, 'id'>;
  weights: EntityTable<Weight, 'datum'>;
  targets: EntityTable<Target, 'ab'>;
  settings: EntityTable<Settings, 'id'>;
  volleTage: EntityTable<VollerTag, 'datum'>;
  uebertragen: EntityTable<Uebertragen, 'was'>;
};
db.version(1).stores({ meals: 'id, datum, zeit', photos: 'id', weights: 'datum', targets: 'ab', settings: 'id' });
db.version(2).stores({ volleTage: 'datum' });
db.version(3).stores({ uebertragen: 'was' });

export const saveMeal = (meal: Meal, photo?: Blob) =>
  db.transaction('rw', db.meals, db.photos, async () => {
    if (photo) await db.photos.put({ id: meal.id, blob: photo });
    await db.meals.put({ ...meal, hatFoto: meal.hatFoto || !!photo });
  });
export const deleteMeal = (id: string) =>
  db.transaction('rw', db.meals, db.photos, db.volleTage, async () => {
    const meal = await db.meals.get(id);
    const photo = await db.photos.get(id);
    await db.meals.delete(id);
    await db.photos.delete(id);
    // Ein leerer Tag ist nicht mehr vollständig, sonst gälte die Markierung für spätere Einträge weiter.
    const voll = meal && !(await db.meals.where('datum').equals(meal.datum).count()) ? await db.volleTage.get(meal.datum) : undefined;
    if (voll) await db.volleTage.delete(voll.datum);
    return async () => {
      if (meal) await saveMeal(meal, photo?.blob);
      if (voll) await db.volleTage.put(voll);
    };
  });
export const FOTO_TAGE = 30;
/** Löscht Fotos, deren Eintrag älter als 30 Tage ist. Mahlzeit und Werte bleiben, noch nicht ausgewertete Fotos auch. */
export const raeumeFotosAuf = (jetzt = Date.now()) =>
  db.transaction('rw', db.meals, db.photos, async () => {
    const alt = await db.meals.where('zeit').below(jetzt - FOTO_TAGE * 86_400_000).filter((m) => !!m.hatFoto && !m.offen).primaryKeys();
    await db.photos.bulkDelete(alt);
    await db.meals.where('id').anyOf(alt).modify({ hatFoto: false });
    return alt.length;
  });
export const repeatMeal = (m: Meal, datum: string, slot: Slot) =>
  saveMeal({ id: uid(), datum, zeit: Date.now(), slot, titel: m.titel, quelle: 'wiederholt', items: m.items.map((i) => ({ ...i, id: uid() })) });

export const patchSettings = async (patch: Partial<Settings>) => {
  const old = await db.settings.get('ich');
  await db.settings.put({ ...old, ...patch, id: 'ich' });
};
export async function saveProfile(profil: Profile, kcal?: number) {
  const p = plan(profil);
  const ziel: Totals = kcal === undefined ? { kcal: p.kcal, eiweiss: p.eiweiss, kohlenhydrate: p.kohlenhydrate, fett: p.fett } : { kcal, ...macrosFor(kcal, profil) };
  await db.transaction('rw', db.settings, db.targets, db.weights, async () => {
    await patchSettings({ profil });
    await db.targets.put({ ab: dayKey(), ...ziel });
    if (kcal === undefined) await db.weights.put({ datum: dayKey(), kg: profil.gewicht });
  });
}
