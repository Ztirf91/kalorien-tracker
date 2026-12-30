# Kalorien-Tracker

PWA: Essen fotografieren, KI schätzt Mengen und Nährwerte, Person korrigiert, Tagebuch und Verlauf liegen auf dem Gerät. Freiwillig überträgt die App sie in eine private Google-Tabelle. Veröffentlichen, Handy-Installation und Rechenannahmen stehen in `README.md`.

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

- `server/` enthält die ganze Serverlogik: `analyze.ts` (KI), `tabelle.ts` (Google-Tabelle), `schutz.ts` (Zugangscode, Limits). `api/` (Vercel) und das Plugin in `vite.config.ts` (lokal) rufen sie nur auf.
- `shared/` enthält die Verträge: `schema.ts` zwischen App, Server und KI, `tabelle.ts` für die Übertragung.
- `google/tabelle.gs` läuft in Google Apps Script, nicht hier. Änderungen muss die Person dort selbst einfügen und neu bereitstellen.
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
- **Fotos** löscht `raeumeFotosAuf()` beim Start nach 30 Tagen, gezählt ab `zeit`. Mahlzeiten und noch nicht ausgewertete Fotos (`offen`) nie automatisch löschen.
- **Getränke** sind Items mit `getraenk: true`, `gramm` steht dann für ml. Keine eigene Tabelle.
- **Google-Tabelle:** Die App schickt ganze Tage und merkt sich den Stand in `uebertragen`. Was dort steht und lokal fehlt, gilt als gelöscht. Wer Daten in großen Mengen ersetzt oder löscht, muss `uebertragen` mit leeren und `geraet` erneuern.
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
- In die Google-Tabelle gehen keine Fotos, Hinweise und Zutaten. `TABELLE_SCHLUESSEL` steht im Inhalt der Anfrage, nie in einer Adresse. Das Repo ist öffentlich: keine Tabellen-Links und keine Gesundheitsdaten hinein.
- Die Gesundheitsgrenzen in `nutrition.ts` (Mindestkalorien, kein Untergewicht als Ziel, ab 18) nur nach Rückfrage ändern.
- Nicht ohne ausdrücklichen Auftrag veröffentlichen (`vercel --prod`).
