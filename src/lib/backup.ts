import { z } from 'zod';
import { db } from './db';
import { uid } from './format';
import { itemTotals } from './nutrition';

// Ohne eval, das die Content-Security-Policy verbietet.
z.config({ jitless: true });

const num = z.number().finite().nonnegative();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Backup = z.object({
  // Früherer Name der App. Bleibt so, damit alte Sicherungen lesbar sind.
  app: z.literal('tellerblick'),
  version: z.literal(1),
  meals: z.array(z.object({
    id: z.string(), datum: day, zeit: num, titel: z.string(),
    slot: z.enum(['Frühstück', 'Mittagessen', 'Abendessen', 'Snack']),
    quelle: z.enum(['foto', 'text', 'manuell', 'wiederholt']),
    offen: z.boolean().optional(), hinweis: z.string().optional(), hatFoto: z.boolean().optional(),
    items: z.array(z.object({
      id: z.string(), name: z.string(), gramm: num, gramm_min: num.optional(), gramm_max: num.optional(),
      kcal_100: num, eiweiss_100: num, kohlenhydrate_100: num, fett_100: num, unsicher: z.boolean().optional(), getraenk: z.boolean().optional(),
    })),
  })),
  weights: z.array(z.object({ datum: day, kg: num })),
  targets: z.array(z.object({ ab: day, kcal: num, eiweiss: num, kohlenhydrate: num, fett: num })),
  profil: z.object({
    geschlecht: z.enum(['m', 'w', 'x']), alter: num, groesse: num, gewicht: num, zielgewicht: num,
    aktivitaet: z.union([z.literal(1.4), z.literal(1.55), z.literal(1.7), z.literal(1.85)]),
    tempo: z.union([z.literal(0), z.literal(0.25), z.literal(0.5)]),
  }).optional(),
  // Fehlt in Sicherungen aus der Zeit vor dem Schalter „Tag vollständig“.
  volleTage: z.array(z.object({ datum: day })).default([]),
  photos: z.array(z.object({ id: z.string(), bild: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/) })),
});

export const blobToDataUrl = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type || 'image/jpeg'};base64,${btoa(s)}`;
};
export const dataUrlToBlob = (u: string) => {
  const [head, data] = u.split(',') as [string, string];
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) });
};

/** Der Zugangscode bleibt bewusst draußen, damit die Datei ihn nicht verrät. */
export async function exportBackup() {
  const photos = [];
  for (const p of await db.photos.toArray()) photos.push({ id: p.id, bild: await blobToDataUrl(p.blob) });
  return JSON.stringify({
    app: 'tellerblick', version: 1,
    meals: await db.meals.toArray(), weights: await db.weights.toArray(), targets: await db.targets.toArray(), volleTage: await db.volleTage.toArray(),
    profil: (await db.settings.get('ich'))?.profil, photos,
  });
}

/** Erst vollständig prüfen, dann in einer Transaktion ersetzen: eine kaputte Datei ändert nichts. */
export async function importBackup(text: string) {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Das ist keine Sicherung aus dem Kalorien-Tracker.'); }
  const r = Backup.safeParse(raw);
  if (!r.success) throw new Error('Die Sicherung ist beschädigt oder stammt aus einer anderen App.');
  const b = r.data;
  const photos = b.photos.map((p) => ({ id: p.id, blob: dataUrlToBlob(p.bild) }));
  await db.transaction('rw', [db.meals, db.photos, db.weights, db.targets, db.volleTage, db.uebertragen, db.settings], async () => {
    await Promise.all([db.meals.clear(), db.photos.clear(), db.weights.clear(), db.targets.clear(), db.volleTage.clear(), db.uebertragen.clear()]);
    await db.meals.bulkPut(b.meals);
    await db.photos.bulkPut(photos);
    await db.weights.bulkPut(b.weights);
    await db.targets.bulkPut(b.targets);
    await db.volleTage.bulkPut(b.volleTage);
    const old = await db.settings.get('ich');
    // Neue Gerätekennung: Was in der Sicherung fehlt, soll in der Google-Tabelle nicht als gelöscht gelten.
    await db.settings.put({ ...old, id: 'ich', profil: b.profil, ...(old?.geraet && { geraet: uid() }) });
  });
  return b.meals.length;
}

const cell = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
const dec = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
/** Semikolon, Dezimalkomma und BOM: öffnet sich in deutschem Excel direkt richtig. */
export async function exportCsv() {
  const rows = ['Datum;Mahlzeit;Titel;Lebensmittel;Gramm;kcal;Eiweiß g;Kohlenhydrate g;Fett g'];
  for (const m of await db.meals.orderBy('datum').toArray())
    for (const i of m.items) {
      const t = itemTotals(i);
      rows.push([m.datum, m.slot, cell(m.titel), cell(i.name), dec(i.gramm), dec(t.kcal), dec(t.eiweiss), dec(t.kohlenhydrate), dec(t.fett)].join(';'));
    }
  return `\uFEFF${rows.join('\r\n')}`;
}

/** Auf dem Handy über das Teilen-Menü (Dateien, iCloud, Drive), sonst als Download. */
export async function deliver(name: string, content: string, type: string) {
  const file = new File([content], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
