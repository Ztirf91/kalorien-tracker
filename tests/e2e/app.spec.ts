import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { handleTabelle } from '../../server/tabelle';
import { google } from '../google-attrappe';

const shot = (p: Page, n: string) => (process.env.SHOTS ? p.screenshot({ path: `shots/${n}.png`, fullPage: true }) : undefined);
/** Gezeichneter Teller in Kameragröße, hochkant gedreht gespeichert und mit GPS-Daten */
const teller = async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="3000"><rect width="4000" height="3000" fill="#8a6a4a"/><circle cx="2000" cy="1500" r="1250" fill="#f4f2ee"/><path d="M1000 1500a1000 1000 0 0 1 2000 0z" fill="#f3e6c4"/><path d="M1000 1500a1000 1000 0 0 0 2000 0z" fill="#8f2f1c"/></svg>`;
  return sharp(Buffer.from(svg)).withExif({ IFD0: { Make: 'Testkamera' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '50/1 55/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
};
const onboard = async (p: Page) => {
  await p.goto('/');
  await p.getByText('Männlich').click();
  await p.getByLabel('Alter').fill('30');
  await p.getByLabel('Größe').fill('180');
  await p.getByLabel('Gewicht heute').fill('90,5');
  await p.getByText('Fast nur sitzend').click();
  await p.getByText('Zügig abnehmen').click();
  await p.getByLabel('Zielgewicht').fill('80');
  await p.getByRole('button', { name: 'Ziel berechnen' }).click();
  await p.getByRole('button', { name: 'Loslegen' }).click();
  await expect(p.getByRole('heading', { name: 'Heute' })).toBeVisible();
};
const setCode = async (p: Page) => {
  await p.goto('/#/profil');
  await p.getByLabel('Zugangscode').fill('testcode-1');
  await p.getByRole('button', { name: 'Code speichern' }).click();
  await expect(p.getByText('Zugangscode ist gespeichert.')).toBeVisible();
  await p.getByRole('link', { name: 'Tagebuch' }).click();
};
const photo = async (p: Page) => p.getByLabel('Essen fotografieren').setInputFiles({ name: 'IMG.jpg', mimeType: 'image/jpeg', buffer: await teller() });

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d|ERR_INTERNET/.test(m.text())) errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

test('Einrichtung prüft Eingaben und schützt vor Untergewicht', async ({ page }) => {
  await page.goto('/');
  await shot(page, '01-start');
  await page.getByRole('button', { name: 'Ziel berechnen' }).click();
  await expect(page.getByText('Wähl bei jeder Frage')).toBeVisible();
  await page.getByText('Weiblich').click();
  await page.getByLabel('Alter').fill('16');
  await page.getByLabel('Größe').fill('170');
  await page.getByLabel('Gewicht heute').fill('65');
  await page.getByText('Etwas aktiv').click();
  await page.getByText('Sanft abnehmen').click();
  await page.getByLabel('Zielgewicht').fill('50');
  await page.getByRole('button', { name: 'Ziel berechnen' }).click();
  await expect(page.getByText(/Untergewicht/)).toBeVisible();
  await expect(page.getByText(/ab 18/)).toBeVisible();
  await page.getByLabel('Alter').fill('35');
  await page.getByLabel('Zielgewicht').fill('60');
  await page.getByRole('button', { name: 'Ziel berechnen' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Tagesziel' })).toBeVisible();
  await shot(page, '02-plan');
});

test('Foto: auswerten, Rückfrage, korrigieren, eintragen, ändern, löschen, zurückholen', async ({ page }) => {
  await onboard(page);
  await shot(page, '03-heute-leer');
  await photo(page);
  await expect(page.getByAltText('Deine Mahlzeit')).toBeVisible();
  await shot(page, '04-foto');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await page.getByLabel('Zugangscode').fill('falschfalsch');
  await page.getByRole('button', { name: 'Speichern und auswerten' }).click();
  await expect(page.getByText('Der Zugangscode stimmt nicht.')).toBeVisible();
  await page.getByLabel('Zugangscode').fill('testcode-1');
  const sent = page.waitForRequest((r) => r.url().endsWith('/api/analyze') && !!r.postData()?.includes('"bild"'));
  await page.getByRole('button', { name: 'Speichern und auswerten' }).click();
  const jpg = Buffer.from(JSON.parse((await sent).postData()!).bild.split(',')[1], 'base64');
  const meta = await sharp(jpg).metadata();
  expect([meta.width, meta.height]).toEqual([960, 1280]); // aufrecht gedreht, verkleinert
  expect(meta.exif).toBeUndefined(); // kein Aufnahmeort
  await expect(page.getByText('Wird ausgewertet')).toBeVisible();

  const summe = page.getByLabel('Summe');
  await expect(summe).toContainText('678'); // 260 + 330 + 88,4
  await expect(summe).toContainText('Wahrscheinlich zwischen');
  await shot(page, '05-ergebnis');
  await page.getByRole('button', { name: 'Ja, ein Klecks' }).click();
  await expect(summe).toContainText('750');
  await expect(page.getByText('Ist Schmand dabei?')).toHaveCount(0);

  await page.getByRole('button', { name: 'Reis, gekocht: mehr' }).click();
  await expect(page.getByLabel('Reis, gekocht: Menge in Gramm')).toHaveValue('225');
  await page.getByLabel('Reis, gekocht: Menge in Gramm').fill('100');
  await expect(summe).toContainText('620');
  await page.getByRole('button', { name: 'Öl zum Braten entfernen' }).click();
  await expect(summe).toContainText('532');
  await page.getByRole('button', { name: 'Die Hälfte' }).click();
  await expect(summe).toContainText('266');
  await page.getByRole('button', { name: 'Abendessen' }).click();
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Abendessen' })).toBeVisible();
  await expect(page.getByText(/^266 von/)).toBeVisible();
  await shot(page, '06-heute');
  await page.reload();
  await expect(page.getByText(/^266 von/)).toBeVisible();

  await page.getByRole('link', { name: /Chili mit Reis/ }).click();
  await page.getByRole('button', { name: 'Schmand entfernen' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/^230 von/)).toBeVisible();
  await page.getByRole('link', { name: /Chili mit Reis/ }).click();
  await page.getByRole('button', { name: 'Mahlzeit löschen' }).click();
  await expect(page.getByText(/^0 von/)).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByText(/^230 von/)).toBeVisible();
});

test('Text, selbst eingeben, wiederholen, vergangener Tag', async ({ page }) => {
  await onboard(page);
  await setCode(page);
  await page.getByRole('link', { name: 'Anders eintragen' }).click();
  await shot(page, '07-anders');
  await page.getByLabel('Oder beschreib es').fill('Chili ohne Schmand');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByText(/^678 von/)).toBeVisible();

  await page.getByRole('button', { name: 'Vorheriger Tag' }).click();
  await expect(page.getByRole('heading', { name: 'Gestern' })).toBeVisible();
  await page.getByRole('link', { name: 'Anders eintragen' }).click();
  await expect(page.getByText('Für Gestern')).toBeVisible();
  await page.getByRole('button', { name: /Chili mit Reis/ }).click();
  await expect(page.getByRole('heading', { name: 'Gestern' })).toBeVisible();
  await expect(page.getByText(/^678 von/)).toBeVisible();

  await page.getByRole('link', { name: 'Anders eintragen' }).click();
  await page.getByRole('button', { name: 'Nährwerte selbst eingeben' }).click();
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByText('Gib jedem Lebensmittel einen Namen.')).toBeVisible();
  await page.getByLabel('Name').fill('Skyr');
  await page.getByLabel('Kalorien').fill('62,5');
  await page.getByLabel('Eiweiß').fill('11');
  await page.getByLabel('Skyr: Menge in Gramm').fill('200');
  await shot(page, '08-selbst');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByText(/^803 von/)).toBeVisible();
});

test('Fehler sind verständlich, Foto lässt sich merken und später auswerten', async ({ page, context }) => {
  await onboard(page);
  await setCode(page);
  await page.getByRole('link', { name: 'Anders eintragen' }).click();
  for (const [t, m] of [['#leer', 'kein Essen'], ['#429', 'Guthaben'], ['#500', 'gerade nicht möglich']] as const) {
    await page.getByLabel('Oder beschreib es').fill(t);
    await page.getByRole('button', { name: /Auswerten|Noch einmal versuchen/ }).click();
    await expect(page.getByText(new RegExp(m))).toBeVisible();
  }
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await context.setOffline(true);
  await photo(page);
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Du bist gerade offline.')).toBeVisible();
  await shot(page, '09-offline');
  await page.getByRole('button', { name: 'Foto merken' }).click();
  await expect(page.getByText('Noch nicht ausgewertet')).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: /Foto von eben/ }).click();
  await page.getByRole('button', { name: 'Jetzt auswerten' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/^678 von/)).toBeVisible();
});

test('kaputtes Bild und Abbruch während der Auswertung', async ({ page }) => {
  await onboard(page);
  await setCode(page);
  await page.getByLabel('Essen fotografieren').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein bild') });
  await expect(page.getByText(/lässt sich nicht öffnen/)).toBeVisible();
  // Antwort verzögern, damit der Abbruch sicher vor dem Ergebnis kommt.
  await page.route('**/api/analyze', async (r) => { await new Promise((ok) => setTimeout(ok, 2000)); await r.continue().catch(() => {}); });
  await page.getByLabel('Oder beschreib es').fill('Reis');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await page.getByText('Zutaten und Mengen werden geschätzt').waitFor();
  await page.getByRole('main').getByRole('button', { name: 'Abbrechen' }).last().click();
  await expect(page.getByLabel('Oder beschreib es')).toHaveValue('Reis');
  await page.waitForTimeout(2500);
  await expect(page.getByLabel('Summe')).toHaveCount(0);
});

test('Übergabe an den Tageskompass', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await onboard(page);
  await expect(page.getByRole('switch', { name: 'Tag vollständig' })).toHaveCount(0);
  await page.goto('/#/profil');
  await page.getByLabel('Sicherung einspielen').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(beispiel()) });
  await expect(page.getByText(/Mahlzeiten eingespielt/)).toBeVisible();
  // Gestern ist vollständig, heute nicht, vor 5 Tagen steht nichts.
  await page.getByRole('link', { name: 'Tagebuch' }).click();
  await expect(page.getByRole('switch', { name: 'Tag vollständig' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Vorheriger Tag' }).click();
  await page.getByText('Tag vollständig').click();
  await expect(page.getByRole('switch', { name: 'Tag vollständig' })).toBeChecked();
  await shot(page, '16-vollstaendig');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Tag vollständig' })).toBeChecked();

  await page.getByRole('link', { name: 'Verlauf' }).click();
  await page.getByRole('button', { name: '30 Tage' }).click();
  await page.getByRole('button', { name: 'Für Tageskompass kopieren' }).click();
  await expect(page.getByText('Kopiert: 6 Tage')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText()), r = JSON.parse(text);
  expect([r.typ, r.v, r.tage.length]).toEqual(['tellerblick', 1, 6]);
  expect(r.tage.map((t: { vollstaendig: boolean }) => t.vollstaendig)).toEqual([false, false, false, false, true, false]);
  const tage: string[] = await page.evaluate(() => [6, 5, 0].map((n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
  expect([r.tage[0].datum, r.tage[5].datum]).toEqual([tage[0], tage[2]]); expect(text).not.toContain(tage[1]);
  for (const t of r.tage) {
    expect(Object.keys(t)).toEqual(['datum', 'kcal', 'eiweiss_g', 'kohlenhydrate_g', 'fett_g', 'vollstaendig']);
    for (const k of ['kcal', 'eiweiss_g', 'kohlenhydrate_g', 'fett_g']) expect(Number.isInteger(t[k]) && t[k] > 0).toBe(true);
  }
  // Zwischenablage gesperrt: Text zum Selbstkopieren
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('gesperrt')); });
  await page.getByRole('button', { name: 'Für Tageskompass kopieren' }).click();
  await expect(page.getByLabel(/Kopieren hat nicht geklappt/)).toHaveValue(text);
  await expect(page.getByText('Kopiert: 6 Tage')).toBeHidden();
  await shot(page, '17-manuell');
});

test('Getränke: auswählen, Menge und Anzahl, getrennt ausgewiesen', async ({ page }) => {
  await onboard(page);
  await setCode(page);
  await page.getByRole('link', { name: 'Anders eintragen' }).click();
  await page.getByLabel('Oder beschreib es').fill('Chili ohne Schmand');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByText(/aus Getränken/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Getränk eintragen' }).click();
  await shot(page, '18-getraenke');
  await page.getByRole('button', { name: /^Bier 0,5 l/ }).click();
  await page.getByRole('button', { name: '0,33 l' }).click();
  await page.getByRole('button', { name: 'Mehr' }).click();
  await expect(page.getByRole('main')).toContainText('277');
  await shot(page, '19-bier');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Getränke' })).toBeVisible();
  await expect(page.getByText(/^956 von/)).toBeVisible();
  await expect(page.getByText('davon 277 kcal aus Getränken')).toBeVisible();
  await page.waitForTimeout(3600);
  await shot(page, '20-heute-getraenke');
  await page.getByRole('link', { name: /2 × Bier, 0,33 l/ }).click();
  await expect(page.getByLabel('Bier: Menge in Milliliter')).toHaveValue('660');
  await page.goto('/#/verlauf');
  await expect(page.getByText(/Aus Getränken kommen im Schnitt 277 kcal am Tag, das sind 29 %/)).toBeVisible();
});

test('Google-Tabelle: Angaben laden, automatisch übertragen, Fehler zeigen', async ({ page }) => {
  const g = google();
  g.blaetter.Ziele!.push(['Zielgewicht', 80, ''], ['Aktivität', 1.7, ''], ['Tempo', 0.5, '']);
  g.blaetter.Gewicht!.push(['2026-12-01', 90]);
  let kaputt = false;
  await page.route('**/api/tabelle', async (r) => {
    if (kaputt) return r.fulfill({ status: 502, json: { fehler: { code: 'tabelle', message: 'Google hat gerade Pause.' } } });
    const a = await handleTabelle(new Request('http://x/api/tabelle', { method: 'POST', body: r.request().postData()!, headers: { 'x-zugangscode': r.request().headers()['x-zugangscode']! } }), g.env, g.holen);
    await r.fulfill({ status: a.status, contentType: 'application/json', body: await a.text() });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Aus meiner Google-Tabelle laden' }).click();
  await page.getByLabel('Zugangscode').fill('testcode-1');
  await page.getByRole('button', { name: 'Speichern und laden' }).click();
  await expect(page.getByText(/Schon bekannt: Aktiv, Zügig abnehmen, Ziel 80 kg/)).toBeVisible();
  await expect(page.getByText('Wie viel bewegst du dich?')).toHaveCount(0);
  await expect(page.getByLabel('Gewicht heute')).toHaveValue('90');
  await shot(page, '21-bekannt');
  await page.getByText('Männlich').click();
  await page.getByLabel('Alter').fill('30');
  await page.getByLabel('Größe').fill('180');
  await page.getByRole('button', { name: 'Ziel berechnen' }).click();
  await page.getByRole('button', { name: 'Loslegen' }).click();
  await page.goto('/#/profil');
  const schalter = page.getByRole('switch', { name: 'Automatisch in die Google-Tabelle übertragen' });
  await expect(schalter).not.toBeChecked();
  await page.getByText('Automatisch übertragen').click();
  await expect(page.getByText(/Zuletzt übertragen/)).toBeVisible();
  await shot(page, '22-tabelle');
  await page.goto('/#/trinken');
  await page.getByRole('button', { name: /^Wein 0,2 l/ }).click();
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect.poll(() => g.zeilen('Mahlzeiten').map((z) => [z[2], z[8]]), { timeout: 8000 }).toEqual([['Wein, 0,2 l', 160]]);
  kaputt = true;
  await page.getByRole('link', { name: /Wein/ }).click();
  await page.getByRole('button', { name: 'Mahlzeit löschen' }).click();
  await page.goto('/#/profil');
  await expect(page.getByText('Google hat gerade Pause.')).toBeVisible({ timeout: 8000 });
  kaputt = false;
  await page.getByRole('button', { name: 'Noch einmal versuchen' }).click();
  await expect.poll(() => g.zeilen('Mahlzeiten')).toEqual([]);
});

/** 60 Tage Beispieldaten über den echten Import */
const beispiel = () => {
  const key = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const it = (id: string, name: string, gramm: number, kcal_100: number, e: number, k: number, f: number) => ({ id, name, gramm, kcal_100, eiweiss_100: e, kohlenhydrate_100: k, fett_100: f });
  const meals = [], weights = [];
  for (let n = 59; n >= 0; n--) {
    if (n % 11 === 5) continue;
    const v = Math.sin(n * 1.7) * 60, d = key(n);
    meals.push({ id: `a${n}`, datum: d, zeit: 1000 - n, slot: 'Frühstück', titel: 'Haferbrei mit Beeren', quelle: 'text', items: [it('1', 'Haferflocken', 70, 370, 13, 59, 7), it('2', 'Skyr', 200, 62, 11, 4, 0.2), it('3', 'Beeren', 120, 45, 1, 8, 0.4)] });
    meals.push({ id: `b${n}`, datum: d, zeit: 2000 - n, slot: 'Mittagessen', titel: 'Hähnchen mit Reis und Brokkoli', quelle: 'text', items: [it('1', 'Hähnchenbrust', 180, 165, 31, 0, 3.6), it('2', 'Reis, gekocht', 220 + v, 130, 2.7, 28, 0.3), it('3', 'Olivenöl', 12, 884, 0, 0, 100)] });
    meals.push({ id: `c${n}`, datum: d, zeit: 3000 - n, slot: 'Abendessen', titel: 'Vollkornbrot mit Käse', quelle: 'text', items: [it('1', 'Vollkornbrot', 120, 220, 8, 41, 1.5), it('2', 'Gouda', 60 + v / 3, 356, 25, 0, 28)] });
    if (n % 2 === 0) weights.push({ datum: d, kg: Math.round((86 + n * 0.07 + Math.sin(n) * 0.5) * 10) / 10 });
  }
  return JSON.stringify({ app: 'tellerblick', version: 1, meals, weights, photos: [], targets: [{ ab: key(59), kcal: 2080, eiweiss: 140, kohlenhydrate: 224, fett: 69 }], profil: { geschlecht: 'm', alter: 30, groesse: 180, gewicht: 90, zielgewicht: 80, aktivitaet: 1.4, tempo: 0.5 } });
};

test('Verlauf, Gewicht, Sicherung', async ({ page }) => {
  await onboard(page);
  await page.goto('/#/verlauf');
  await expect(page.getByText('noch nichts eingetragen')).toBeVisible();
  await page.goto('/#/profil');
  await shot(page, '10-profil');
  await page.getByLabel('Sicherung einspielen').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByText(/beschädigt/)).toBeVisible();
  await page.getByLabel('Sicherung einspielen').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(beispiel()) });
  await expect(page.getByText(/Mahlzeiten eingespielt/)).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tabelle für Excel' }).click();
  expect((await dl).suggestedFilename()).toMatch(/\.csv$/);

  await page.getByRole('link', { name: 'Verlauf' }).click();
  await expect(page.getByText(/\d von 6 Tagen eingetragen, ohne heute/)).toBeVisible();
  await shot(page, '11-verlauf7');
  await page.getByRole('button', { name: '30 Tage' }).click();
  await page.getByRole('slider').press('ArrowLeft');
  await page.getByRole('slider').press('ArrowLeft');
  await expect(page.getByRole('link', { name: /Ansehen/ })).toBeVisible();
  await shot(page, '12-verlauf30');
  await expect(page.getByText(/Daraus ergibt sich ein Verbrauch/)).toBeVisible();
  await page.getByRole('button', { name: '90 Tage' }).click();
  await shot(page, '13-verlauf90');

  await page.getByRole('link', { name: 'Gewicht' }).click();
  await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
  await expect(page.getByText(/zwischen 30 und 350/)).toBeVisible();
  await page.getByLabel('Gewicht in kg').fill('85,8');
  await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
  await expect(page.getByText('85,8 kg', { exact: true })).toBeVisible();
  await shot(page, '14-gewicht');

  await page.getByRole('link', { name: 'Tagebuch' }).click();
  await shot(page, '15-heute-voll');
  await page.goto('/#/profil');
  await page.getByRole('button', { name: 'Selbst festlegen' }).click();
  await page.getByLabel('Tagesziel').fill('900');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText(/Grundumsatz/)).toBeVisible();
  await page.getByLabel('Tagesziel').fill('2200');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('2.200')).toBeVisible();
  await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
  await page.getByRole('button', { name: 'Alles löschen' }).click();
  await expect(page.getByRole('heading', { name: 'Essen fotografieren, Makros sehen' })).toBeVisible();
});

for (const width of [320, 390, 768])
  test(`nichts ragt bei ${width} px über den Rand, Tasten sind groß genug`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/');
    // Innen statt am Dokument messen: overflow-x: clip verdeckt überbreite Inhalte.
    await page.getByRole('button', { name: 'Ziel berechnen' }).waitFor();
    expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('main input, main button, main label, main h1')].map((e) => e.getBoundingClientRect().right)) - innerWidth), 'Start').toBeLessThanOrEqual(0);
    await onboard(page);
    await page.goto('/#/profil');
    await page.getByLabel('Sicherung einspielen').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(beispiel()) });
    await expect(page.getByText(/Mahlzeiten eingespielt/)).toBeVisible();
    for (const r of ['heute', 'neu', 'trinken', 'verlauf', 'gewicht', 'profil', 'mahlzeit/b0']) {
      await page.goto(`/#/${r}`);
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), r).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('main input:not(.sr-only), main button, main a, main h1, main h2, main dl')].map((e) => e.getBoundingClientRect().right)) - innerWidth), `${r}: Inhalt`).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() => [...document.querySelectorAll('button, main a, nav a, label.knopf')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.height < 43.5 || b.width < 43.5); }).map((e) => e.textContent || e.getAttribute('aria-label')));
      expect(small, r).toEqual([]);
    }
  });

test('PWA: installierbar, startet offline, Daten bleiben', async ({ page, context }) => {
  await onboard(page);
  const m = await (await page.request.get('/manifest.webmanifest')).json();
  expect(m).toMatchObject({ display: 'standalone', start_url: '/' });
  for (const i of m.icons) {
    const meta = await sharp(await (await page.request.get(`/${i.src}`)).body()).metadata();
    expect(`${meta.width}x${meta.height}`).toBe(i.sizes);
  }
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Heute' })).toBeVisible();
  await page.goto('/#/neu');
  await page.getByRole('button', { name: 'Nährwerte selbst eingeben' }).click();
  await page.getByLabel('Name').fill('Apfel');
  await page.getByLabel('Kalorien').fill('52');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(page.getByText(/^52 von/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^52 von/)).toBeVisible();
});
