import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, exportCsv, importBackup } from '../../src/lib/backup';
import { db, deleteMeal, raeumeFotosAuf, saveMeal, saveProfile, type Meal } from '../../src/lib/db';
import { summarize } from '../../src/lib/history';
import { lastDays } from '../../src/lib/dates';
import { tageskompass } from '../../src/lib/tageskompass';

const meal = (o: Partial<Meal> = {}): Meal => ({ id: 'm1', datum: '2026-12-28', zeit: 1, slot: 'Mittagessen', titel: 'Chili; "scharf"', quelle: 'foto', items: [{ id: 'i', name: 'Reis', gramm: 150, kcal_100: 130, eiweiss_100: 2.7, kohlenhydrate_100: 28, fett_100: 0.3 }], ...o });
beforeEach(async () => { for (const t of db.tables) await t.clear(); });

describe('Sicherung', () => {
  it('kommt mit Foto unverändert zurück und verrät den Code nicht', async () => {
    await db.settings.put({ id: 'ich', code: 'supergeheim' });
    await saveProfile({ geschlecht: 'm', alter: 30, groesse: 180, gewicht: 90, zielgewicht: 80, aktivitaet: 1.4, tempo: 0.5 });
    await saveMeal(meal(), new Blob([new Uint8Array([1, 2, 255])], { type: 'image/jpeg' }));
    const before = [await db.meals.toArray(), await db.weights.toArray(), await db.targets.toArray()];
    const file = await exportBackup();
    expect(file).not.toContain('supergeheim');
    await db.meals.clear(); await db.photos.clear(); await db.weights.clear(); await db.targets.clear();
    expect(await importBackup(file)).toBe(1);
    expect([await db.meals.toArray(), await db.weights.toArray(), await db.targets.toArray()]).toEqual(before);
    expect((await db.settings.get('ich'))?.code).toBe('supergeheim');
    expect(await db.photos.count()).toBe(1);
  });
  it('kaputte Datei ändert nichts', async () => {
    await saveMeal(meal());
    for (const bad of ['quatsch', '{}', '{"app":"tellerblick","version":1,"meals":[{"id":1}]}']) await expect(importBackup(bad)).rejects.toThrow();
    expect(await db.meals.count()).toBe(1);
  });
  it('Excel-Tabelle: Trennzeichen, Anführungszeichen, Formelschutz', async () => {
    await saveMeal(meal({ titel: '=SUMME(1)' })); await saveMeal(meal({ id: 'm2' }));
    const csv = await exportCsv();
    expect(csv).toContain(`"'=SUMME(1)"`); expect(csv).toContain('"Chili; ""scharf"""'); expect(csv).toContain(';150;195;4,1;42;0,5');
  });
  it('Löschen lässt sich rückgängig machen', async () => {
    await saveMeal(meal(), new Blob(['x']));
    const undo = await deleteMeal('m1');
    expect(await db.meals.count()).toBe(0); expect(await db.photos.count()).toBe(0);
    await undo();
    expect(await db.meals.count()).toBe(1); expect(await db.photos.count()).toBe(1);
  });
});

describe('Alte Fotos', () => {
  it('verschwinden nach 30 Tagen, Mahlzeiten, Werte und offene Fotos bleiben', async () => {
    const T = 86_400_000, jetzt = 100 * T, foto = () => new Blob(['x']);
    await saveMeal(meal({ id: 'alt', zeit: jetzt - 31 * T }), foto());
    await saveMeal(meal({ id: 'genau30', zeit: jetzt - 30 * T }), foto());
    await saveMeal(meal({ id: 'offen', zeit: jetzt - 90 * T, offen: true, items: [] }), foto());
    // Heute für einen lange vergangenen Tag eingetragen: Das Foto ist neu.
    await saveMeal(meal({ id: 'nachgetragen', datum: '1970-01-02', zeit: jetzt }), foto());
    await saveMeal(meal({ id: 'ohne', zeit: 1 }));
    const vorher = await db.meals.get('alt');
    expect(await raeumeFotosAuf(jetzt)).toBe(1);
    expect((await db.photos.toCollection().primaryKeys()).sort()).toEqual(['genau30', 'nachgetragen', 'offen']);
    expect(await db.meals.count()).toBe(5);
    expect(await db.meals.get('alt')).toEqual({ ...vorher, hatFoto: false });
    expect(await raeumeFotosAuf(jetzt)).toBe(0);
  });
});

describe('Tag vollständig', () => {
  it('kommt mit in die Sicherung, alte Sicherungen bleiben lesbar', async () => {
    await saveMeal(meal()); await db.volleTage.put({ datum: '2026-12-28' });
    const file = await exportBackup();
    await db.volleTage.clear(); await importBackup(file);
    expect(await db.volleTage.toArray()).toEqual([{ datum: '2026-12-28' }]);
    const { volleTage: _, ...alt } = JSON.parse(file);
    await importBackup(JSON.stringify(alt));
    expect(await db.meals.count()).toBe(1); expect(await db.volleTage.count()).toBe(0);
  });
  it('verfällt mit der letzten Mahlzeit des Tages und kommt beim Rückgängigmachen zurück', async () => {
    await saveMeal(meal()); await saveMeal(meal({ id: 'm2' })); await db.volleTage.put({ datum: '2026-12-28' });
    await deleteMeal('m2'); expect(await db.volleTage.count()).toBe(1);
    const undo = await deleteMeal('m1'); expect(await db.volleTage.count()).toBe(0);
    await undo(); expect(await db.volleTage.count()).toBe(1);
  });
});

describe('Übergabe an den Tageskompass', () => {
  const heute = '2026-12-30';
  it('mehrere Tage: Summen ganzzahlig, nur die letzten 7 Tage, leere Tage fehlen', () => {
    const r = tageskompass([meal(), meal({ id: 'b' }), meal({ id: 'c', datum: heute }), meal({ id: 'd', datum: '2026-12-24' }), meal({ id: 'alt', datum: '2026-12-23' })], ['2026-12-28', '2026-12-29'], heute);
    expect(r).toEqual({ typ: 'tellerblick', v: 1, tage: [
      { datum: '2026-12-24', kcal: 195, eiweiss_g: 4, kohlenhydrate_g: 42, fett_g: 0, vollstaendig: false },
      { datum: '2026-12-28', kcal: 390, eiweiss_g: 8, kohlenhydrate_g: 84, fett_g: 1, vollstaendig: true },
      { datum: '2026-12-30', kcal: 195, eiweiss_g: 4, kohlenhydrate_g: 42, fett_g: 0, vollstaendig: false },
    ] });
    expect(JSON.stringify(r)).not.toMatch(/Chili|Reis/);
  });
  it('offenes Foto: Tag ist nie vollständig, allein zählt es nicht als Eintrag', () => {
    const offen = meal({ id: 'o', offen: true, items: [] });
    expect(tageskompass([meal(), offen], ['2026-12-28'], heute).tage).toMatchObject([{ kcal: 195, vollstaendig: false }]);
    expect(tageskompass([offen], ['2026-12-28'], heute).tage).toEqual([]);
  });
  it('0 kcal ist ein Eintrag, kein leerer Tag', () => {
    expect(tageskompass([meal({ items: [{ ...meal().items[0]!, kcal_100: 0, eiweiss_100: 0, kohlenhydrate_100: 0, fett_100: 0 }] })], [], heute).tage).toMatchObject([{ kcal: 0 }]);
  });
});

describe('Verlauf', () => {
  it('leere Tage und offene Fotos verfälschen den Schnitt nicht', () => {
    const s = summarize([meal(), meal({ id: 'b', datum: '2026-12-29' }), meal({ id: 'c', datum: '2026-12-30', offen: true, items: [] }), meal({ id: 'alt', datum: '2026-01-01' })], [], lastDays(7, '2026-12-30'), '2026-12-30');
    expect(s.eingetragen).toBe(2); expect(s.schnitt.kcal).toBeCloseTo(195); expect(s.quellen).toEqual([{ name: 'Reis', kcal: 390 }]);
  });
  it('der laufende Tag drückt den Schnitt nicht', () => {
    const tag = '2026-12-30', halb = meal({ id: 'h', datum: tag, items: [{ ...meal().items[0]!, gramm: 10 }] });
    const s = summarize([meal(), halb], [], lastDays(7, tag), tag);
    expect(s.schnitt.kcal).toBeCloseTo(195); expect([s.eingetragen, s.moeglich, s.ohneHeute]).toEqual([1, 2, true]);
    expect(s.auffaellig.join()).toContain('Mittagessen (100 %)'); expect(s.quellen[0]!.kcal).toBeCloseTo(195);
    expect(summarize([halb], [], lastDays(7, tag), tag).schnitt.kcal).toBeCloseTo(13);
  });
  it('ganz leer', () => { const s = summarize([], [], lastDays(7)); expect(s.schnitt.kcal).toBe(0); expect(s.auffaellig).toEqual([]); });
});
