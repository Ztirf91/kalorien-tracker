# Kalorien-Tracker

PWA: Essen fotografieren, KI schätzt Mengen und Nährwerte, Person korrigiert, Tagebuch und Verlauf liegen nur auf dem Gerät. Veröffentlichen, Handy-Installation und Rechenannahmen stehen in `README.md`.

## Befehle

```
npm run dev                                   # http://localhost:5173, inkl. /api/analyze
npm test                                      # Unit-Tests
npx vitest run tests/unit/nutrition.test.ts   # eine Testdatei
npm run build                                 # Typprüfung (tsc) und Build
npm run test:e2e                              # Playwright, baut selbst, nutzt eine KI-Attrappe
npx playwright test -g "Verlauf"              # ein Ablauf-Test
```

Ohne Playwright-Chromium geht installiertes Chrome: `PW_CHROMIUM` auf den Pfad der `chrome.exe` setzen.

## Vor dem Abschluss

- Immer `npm test` und `npm run build`. Bei Änderungen an Oberfläche oder Abläufen auch `npm run test:e2e`.
- Neue Rechenlogik und behobene Fehler bekommen einen Test.
- Tests laufen nie gegen die echte OpenAI-API. Echte Auswertungen kosten Geld: nur auf ausdrücklichen Wunsch.

## Aufbau

- `server/analyze.ts` enthält die ganze Serverlogik. `api/analyze.ts` (Vercel) und das Plugin in `vite.config.ts` (lokal) rufen sie nur auf.
- `shared/schema.ts` ist der Vertrag zwischen App, Server und KI.
- `src/lib/` enthält Logik ohne React, `src/screens/` die Seiten, `src/components/` gemeinsame Bausteine.

## Regeln, die man dem Code nicht sofort ansieht

- **Importe:** In `api/` und `server/` relative Importe mit `.js`-Endung, sonst bricht die Vercel-Function. In `src/` ohne Endung.
- **Nährwerte** werden pro 100 g gespeichert, Summen immer berechnet (`itemTotals`, `sumItems`), nie mitgespeichert.
- **KI-Werte** gehen immer durch `sanitize()`, bevor sie den Server verlassen.
- **Tage** sind lokale `JJJJ-MM-TT`-Schlüssel. Immer `src/lib/dates.ts` nutzen, nie `toISOString()`: das verschiebt Einträge kurz nach Mitternacht auf den Vortag.
- **Zahlen** mit `n0`/`n1` ausgeben und mit `parseNum`/`NumField` einlesen, wegen Dezimalkomma.
- **Früherer Name „tellerblick“** bleibt als Datenbankname, in Sicherungen und als Vercel-Projekt. Umbenennen macht vorhandene Einträge unerreichbar.
- **Datenbank:** Auf den Geräten liegen echte Daten ohne Serverkopie. `db.version(1)` nicht ändern, sondern eine neue Version ergänzen. Neue Felder auch in das Schema in `backup.ts` aufnehmen, sonst gehen sie beim Einspielen verloren. Alte Sicherungen müssen lesbar bleiben.
- **Content-Security-Policy** (`vercel.json`) gilt nur auf Vercel, Verstöße fallen lokal nicht auf. Kein `eval`, keine fremden Skripte, Schriften oder Adressen; Zod im Browser bleibt `jitless`.
- **Navigation** läuft über Hash-Routen in `src/lib/route.ts`, kein Router-Paket.

## Oberfläche

- Texte auf Deutsch, per Du, kurz. Fehlermeldungen sagen, was zu tun ist.
- Leitmotiv ist gestempelte Keramik auf Kobaltblau. Der Teller (`Teller.tsx`) zeigt Daten: Blätter stehen für den Anteil am Ziel, Farben für die Makros. Keine reine Deko, keine Verläufe, keine Kästen um Abschnitte.
- Farben und Klassen aus `src/index.css` verwenden (`knopf haupt`, `feld`, `karte`), keine neuen Farbwerte in Komponenten.
- Zuerst fürs Handy: ab 320 px ohne seitliches Scrollen, Tippflächen mindestens 44 px. Die Ablauf-Tests prüfen beides.
- Muss offline starten und Einträge von Hand annehmen.

## Sicherheit

- `.env` nicht lesen, ausgeben oder committen. Neue Variablen ohne Wert in `.env.example` eintragen.
- `OPENAI_API_KEY` bleibt auf dem Server: nie in `src/` und nie mit `VITE_`-Präfix.
- Zugangscode-Prüfung und Auswertungslimit nicht lockern. Der Zugangscode gehört nicht in Sicherungen, Fotos und Eingaben nicht in Logs.
- Die Gesundheitsgrenzen in `nutrition.ts` (Mindestkalorien, kein Untergewicht als Ziel, ab 18) nur nach Rückfrage ändern.
- Nicht ohne ausdrücklichen Auftrag veröffentlichen (`vercel --prod`).
