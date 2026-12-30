import { readFileSync } from 'node:fs';
import vm from 'node:vm';

type Zelle = string | number | boolean | Date;
/** Nachgebautes Google: führt das echte Skript aus google/tabelle.gs gegen Blätter im Speicher aus. */
export function google() {
  const blaetter: Record<string, Zelle[][]> = {}, zeilenMax: Record<string, number> = {}, eigenschaften: Record<string, string> = {}, log: string[] = [];
  const blatt = (name: string) => {
    const z = blaetter[name]!;
    return {
      getLastRow: () => z.reduce((n, r, i) => (r.some((c) => c !== '' && c !== undefined) ? i + 1 : n), 0),
      getMaxRows: () => zeilenMax[name]!, insertRowsAfter: (_: number, n: number) => { zeilenMax[name]! += n; },
      setFrozenRows: () => {}, appendRow: (r: Zelle[]) => { z.push(r); },
      getRange: (r: number, c: number, nr = 1, nc = 1) => {
        if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > zeilenMax[name]!) throw new Error('Bereich außerhalb des Blatts');
        const setz = (f: (i: number, j: number) => Zelle) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { while (z.length < r + i) z.push([]); z[r + i - 1]![c + j - 1] = f(i, j); } };
        const bereich = {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => z[r + i - 1]?.[c + j - 1] ?? '')),
          setValues: (v: Zelle[][]) => { if (v.length !== nr || v.some((x) => x.length !== nc)) throw new Error('Falsche Größe'); setz((i, j) => { const w = v[i]![j]!; if (typeof w === 'string' && w.startsWith('=')) throw new Error('Formel'); return w; }); return bereich; },
          setValue: (v: Zelle) => { setz(() => v); return bereich; }, setNumberFormat: () => bereich, setFontWeight: () => bereich, clearContent: () => { setz(() => ''); return bereich; },
        };
        return bereich;
      },
    };
  };
  const ctx = vm.createContext({
    SpreadsheetApp: { flush: () => {}, getActiveSpreadsheet: () => ({ getSheetByName: (n: string) => (blaetter[n] ? blatt(n) : null), insertSheet: (n: string) => { blaetter[n] = []; zeilenMax[n] = 40; return blatt(n); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => eigenschaften[k] ?? null, setProperty: (k: string, v: string) => { eigenschaften[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d: Date) => d.toISOString().slice(0, 10) }, Session: { getScriptTimeZone: () => 'Europe/Berlin' },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t: string) => ({ setMimeType: () => t }) }, Logger: { log: (t: string) => log.push(t) },
  });
  vm.runInContext(readFileSync('google/tabelle.gs', 'utf8'), ctx);
  const gs = ctx as unknown as { einrichten: () => void; doPost: (e: unknown) => string };
  gs.einrichten();
  const anfragen: { url: string; body: any }[] = [];
  const holen = (async (url: string, init: RequestInit) => {
    anfragen.push({ url, body: JSON.parse(init.body as string) });
    return new Response(gs.doPost({ postData: { contents: init.body } }));
  }) as typeof fetch;
  return {
    blaetter, log, anfragen, holen, einrichten: gs.einrichten,
    zeilen: (n: string) => blaetter[n]!.slice(1).filter((r) => r.some((c) => c !== '')),
    env: { APP_ZUGANGSCODE: 'testcode-1', TABELLE_URL: 'https://script.google.com/macros/s/test-1/exec', TABELLE_SCHLUESSEL: eigenschaften.SCHLUESSEL! } as unknown as NodeJS.ProcessEnv,
  };
}
