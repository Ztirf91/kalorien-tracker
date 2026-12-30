import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLimits } from '../../server/schutz';
import { handleTabelle } from '../../server/tabelle';
import { exportBackup, importBackup } from '../../src/lib/backup';
import { db, deleteMeal, patchSettings, saveMeal, saveProfile, type Meal } from '../../src/lib/db';
import { getraenkeKcal, GETRAENKE, trinkItem, trinkTitel } from '../../src/lib/getraenke';
import { ladeAngaben, schalteTabelle, uebertrage } from '../../src/lib/tabelle';
import { google } from '../google-attrappe';

let g: ReturnType<typeof google>;
let kaputt: Response | null;
const post = (body: unknown, code = 'testcode-1', env = g.env) => handleTabelle(new Request('http://x/api/tabelle', { method: 'POST', body: JSON.stringify(body), headers: { 'x-zugangscode': code } }), env, g.holen);
const meal = (o: Partial<Meal> = {}): Meal => ({ id: 'm1', datum: '2026-12-28', zeit: 1, slot: 'Mittagessen', titel: 'Reis', quelle: 'foto', hinweis: 'geheimer Hinweis', items: [{ id: 'i', name: 'Reis', gramm: 200, kcal_100: 130, eiweiss_100: 2.7, kohlenhydrate_100: 28, fett_100: 0.3 }], ...o });
const bier = trinkItem(GETRAENKE[0]!, 500, 2);
beforeEach(async () => {
  for (const t of db.tables) await t.clear();
  resetLimits(); g = google(); kaputt = null;
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async (p: string, init: RequestInit) => kaputt ?? handleTabelle(new Request(`http://x${p}`, init), g.env, g.holen));
  await db.settings.put({ id: 'ich', code: 'testcode-1' });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Getränke', () => {
  it('rechnen Menge und Anzahl und zählen getrennt vom Essen', () => {
    expect(getraenkeKcal([bier, ...meal().items])).toBe(420);
    expect(trinkTitel(GETRAENKE[0]!, 500, 2)).toBe('2 × Bier, 0,5 l');
    expect(trinkTitel(GETRAENKE.find((x) => x.name === 'Schnaps')!, 20, 1)).toBe('Schnaps, 2 cl');
  });
  it('bleiben in der Sicherung Getränke', async () => {
    await saveMeal(meal({ items: [bier] }));
    await importBackup(await exportBackup());
    expect((await db.meals.get('m1'))!.items[0]!.getraenk).toBe(true);
  });
});

describe('Übertragung', () => {
  it('ist anfangs aus', async () => {
    await saveMeal(meal()); await uebertrage();
    expect(g.anfragen).toHaveLength(0);
  });
  it('schreibt Mahlzeiten, Summen, Gewicht und Ziele, aber keine Fotos, Hinweise und Zutaten', async () => {
    await saveProfile({ geschlecht: 'x', alter: 40, groesse: 180, gewicht: 90, zielgewicht: 80, aktivitaet: 1.55, tempo: 0.25 });
    await saveMeal(meal(), new Blob(['bild'])); await saveMeal(meal({ id: 'm2', zeit: 2, titel: '2 × Bier', slot: 'Abendessen', items: [bier] }));
    await saveMeal(meal({ id: 'm3', offen: true, items: [] })); await db.volleTage.put({ datum: '2026-12-28' });
    await schalteTabelle(true);
    expect(g.zeilen('Mahlzeiten').map((z) => z.slice(0, 10))).toEqual([
      ['2026-12-28', 'Mittagessen', 'Reis', 260, 5.4, 56, 0.6, '', 0, 'm1'],
      ['2026-12-28', 'Abendessen', '2 × Bier', 420, 5, 31, 0, 'Bier 1.000 ml', 420, 'm2'],
    ]);
    const ziel = (await db.targets.toArray())[0]!.kcal;
    expect(g.zeilen('Tage')).toEqual([['2026-12-28', 680, 10, 87, 1, 420, 'nein', ziel]]); // offenes Foto: nicht vollständig
    expect(g.zeilen('Gewicht')).toEqual([[(await db.weights.toArray())[0]!.datum, 90]]);
    expect(await ladeAngaben()).toEqual({ geschlecht: 'x', alter: 40, groesse: 180, gewicht: 90, zielgewicht: 80, aktivitaet: 1.55, tempo: 0.25 });
    const alles = JSON.stringify(g.anfragen);
    for (const x of ['geheimer Hinweis', 'items', 'bild', 'testcode-1']) expect(alles).not.toContain(x);
    expect(g.anfragen.every((a) => !a.url.includes('?') && !a.url.includes(g.env.TABELLE_SCHLUESSEL!))).toBe(true);
  });
  it('sendet nur Änderungen und nimmt Gelöschtes heraus', async () => {
    await saveMeal(meal()); await saveMeal(meal({ id: 'm2', datum: '2026-12-29' })); await db.weights.put({ datum: '2026-12-28', kg: 90 });
    await schalteTabelle(true); await uebertrage();
    expect(g.anfragen).toHaveLength(1);
    await deleteMeal('m1'); await db.weights.delete('2026-12-28'); await uebertrage();
    expect(g.anfragen[1]!.body.tage.map((t: { datum: string }) => t.datum)).toEqual(['2026-12-28']);
    expect(g.zeilen('Mahlzeiten')).toHaveLength(1); expect(g.zeilen('Tage').map((z) => z[0])).toEqual(['2026-12-29']); expect(g.zeilen('Gewicht')).toEqual([]);
    await uebertrage(); expect(g.anfragen).toHaveLength(2);
  });
  it('überträgt viele Tage in mehreren Paketen, das Blatt wächst mit', async () => {
    for (let i = 0; i < 70; i++) await saveMeal(meal({ id: `x${i}`, datum: new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10) }));
    await schalteTabelle(true);
    expect(g.anfragen).toHaveLength(3); expect(g.zeilen('Tage')).toHaveLength(70); expect(g.zeilen('Mahlzeiten')).toHaveLength(70);
  });
  it('ein Fehler verliert nichts, der nächste Versuch holt nach', async () => {
    await saveMeal(meal()); kaputt = Response.json({ fehler: { code: 'tabelle', message: 'kaputt' } }, { status: 502 });
    await schalteTabelle(true); expect(await db.uebertragen.count()).toBe(0);
    kaputt = null; await uebertrage(); expect(g.zeilen('Tage')).toHaveLength(1);
  });
  it('Einspielen einer älteren Sicherung und ein leeres Gerät löschen nichts in der Tabelle', async () => {
    const leer = await exportBackup();
    await saveMeal(meal()); await schalteTabelle(true);
    await importBackup(leer); await uebertrage();
    expect(g.zeilen('Mahlzeiten')).toHaveLength(1);
    // Dieselbe Mahlzeit unter neuer Gerätekennung ersetzt die alte Zeile, statt sie zu verdoppeln.
    await saveMeal(meal({ titel: 'Reis neu' })); await uebertrage();
    expect(g.zeilen('Mahlzeiten').map((z) => z[2])).toEqual(['Reis neu']);
  });
  it('Antwort nach dem Löschen aller Daten legt nichts wieder an', async () => {
    await saveMeal(meal()); await patchSettings({ tabelle: true, geraet: 'geraet-eins' });
    const holen = g.holen;
    g.holen = (async (u: string, i: RequestInit) => { await db.settings.clear(); await db.uebertragen.clear(); return holen(u, i); }) as typeof fetch;
    await uebertrage();
    expect(await db.settings.count()).toBe(0); expect(await db.uebertragen.count()).toBe(0);
  });
  it('Titel werden nie zu Formeln', async () => {
    await saveMeal(meal({ titel: '=IMPORTXML("x")' })); await schalteTabelle(true);
    expect(g.zeilen('Mahlzeiten')[0]![2]).toBe(' =IMPORTXML("x")');
  });
});

describe('Angaben aus der Tabelle', () => {
  it('nimmt nur gültige Werte, auch mit Komma und als Text', async () => {
    const setz = (a: string, w: string | number) => { g.blaetter.Ziele!.push([a, w, '']); };
    setz('Zielgewicht', 80); setz('Aktivität', '1,7'); setz('Tempo', 0.5); setz('Größe', 12); setz('Geschlecht', 'Quatsch'); setz('Alter', '');
    g.blaetter.Gewicht!.push(['2026-12-01', 91], ['2026-12-05', 90]);
    expect(await ladeAngaben()).toEqual({ zielgewicht: 80, aktivitaet: 1.7, tempo: 0.5, gewicht: 90 });
  });
});

describe('Schutz', () => {
  it('ohne Code, ohne Einrichtung, mit fremder Adresse oder Unsinn geht nichts an Google', async () => {
    expect((await post({ aktion: 'ziele' }, 'falsch')).status).toBe(401);
    expect((await post({ aktion: 'ziele' }, 'testcode-1', { ...g.env, TABELLE_SCHLUESSEL: '' })).status).toBe(503);
    for (const u of ['', 'https://boese.example/macros/s/x/exec', 'https://script.google.com.boese.example/macros/s/x/exec']) expect((await post({ aktion: 'ziele' }, 'testcode-1', { ...g.env, TABELLE_URL: u })).status).toBe(503);
    for (const b of [null, {}, { aktion: 'loeschen' }, { aktion: 'speichern', geraet: 'geraet-eins', tage: [{ datum: 'gestern' }] }]) expect((await post(b)).status).toBe(400);
    expect(g.anfragen).toHaveLength(0);
  });
  it('falscher Schlüssel und Fehlerseiten von Google ergeben verständliche Fehler ohne Geheimnisse', async () => {
    const r = await post({ aktion: 'ziele' }, 'testcode-1', { ...g.env, TABELLE_SCHLUESSEL: 'f'.repeat(64) }), t = await r.text();
    expect(r.status).toBe(502); expect(t).toContain('TABELLE_SCHLUESSEL'); expect(t).not.toContain('ffff');
    g.holen = (async () => new Response('<html>Anmelden</html>')) as unknown as typeof fetch;
    expect(await (await post({ aktion: 'ziele' })).text()).toContain('Web-App');
  });
  it('einrichten behält den Schlüssel beim zweiten Mal', () => { g.einrichten(); expect(g.log[1]).toBe(g.log[3]); expect(g.log[1]).toMatch(/^[0-9a-f]{64}$/); });
});
