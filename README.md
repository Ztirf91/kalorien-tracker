# Kalorien-Tracker

Kalorien-Tracker fürs Handy: Essen fotografieren, die KI schätzt Mengen und Nährwerte, du korrigierst, fertig. Installierbar als PWA, ohne Konto. Einträge liegen auf dem Gerät und gehen nur auf Wunsch zusätzlich in eine eigene Google-Tabelle.

| Tagebuch | Auswertung | Getränke | Verlauf | Gewicht |
|---|---|---|---|---|
| ![Tagesstand als Teller mit Kalorien, Getränken und Makros](docs/tagebuch.png) | ![Geschätzte Mahlzeit mit Rückfrage und Kalorienspanne](docs/auswertung.png) | ![Auswahl von Getränken mit Größe und Kalorien](docs/getraenke.png) | ![Kalorien der letzten 30 Tage](docs/verlauf.png) | ![Gewichtstrend mit Zielgewicht](docs/gewicht.png) |

Die Screenshots zeigen Beispieldaten und einen gezeichneten Teller.

**Gestaltung:** Das Vorbild ist handgestempelte Keramik. Der Tag ist ein Teller, jedes der 24 Blätter am Rand steht für einen gleichen Teil des Tagesziels und trägt die Farbe von Eiweiß, Kohlenhydraten oder Fett. Mahlzeiten ohne Foto bekommen ein Muster aus ihren eigenen Makros.

## Funktionen

- **Foto oder Text auswerten:** Die KI zerlegt die Mahlzeit in Zutaten mit Gramm und Nährwerten und stellt höchstens eine Rückfrage, wenn die Antwort viel ausmacht.
- **Ehrliche Schätzung:** Statt nur einer Zahl gibt es eine Spanne, unsichere Zutaten sind markiert, jede Menge lässt sich korrigieren.
- **Tagesziel** aus Körperdaten, Aktivität und gewünschtem Tempo, mit Schutz vor zu wenig Kalorien und Untergewicht.
- **Verlauf und Gewichtstrend:** Aus Tagebuch und Waage schätzt die App nach einigen Wochen den tatsächlichen Verbrauch.
- **Getränke mit zwei Tipps:** Bier, Wein, Cocktails und mehr mit Größe und Anzahl. Das Tagebuch zeigt, wie viele Kalorien davon getrunken sind.
- **Offline nutzbar:** Einträge von Hand gehen immer, Fotos lassen sich merken und später auswerten.
- **Wenig Speicher:** Fotos werden verkleinert und nach 30 Tagen gelöscht, Mahlzeiten und Werte bleiben.
- **Eigene Daten:** Sicherung als Datei, Export für Excel, Tagessummen der letzten 7 Tage per Knopf in die Zwischenablage (für meinen Tagesplaner). Auf Wunsch automatische Übertragung in eine private Google-Tabelle.

## Technik

React 19, TypeScript, Vite, Tailwind, Dexie (IndexedDB), Workbox, Zod, OpenAI Responses API, Vercel Functions, Vitest, Playwright.

Einige Entscheidungen dahinter:

- **Kein Nutzerkonto, keine Datenbank auf dem Server.** Tagebuch und Fotos liegen in IndexedDB. Zum Auswerten geht das Foto verkleinert und ohne Metadaten wie den Aufnahmeort über den Server an OpenAI.
- **Der API-Key bleibt auf dem Server.** Zwei Functions nehmen Anfragen an, geschützt durch Zugangscode und Limits.
- **KI-Antworten werden geprüft.** Ein gemeinsames Zod-Schema legt das Format fest, danach fängt eine Plausibilitätsprüfung unmögliche Werte ab, etwa Kalorien, die nicht zu den Makros passen.
- **Übertragung ohne doppelte Zeilen.** Die App merkt sich, was schon in der Tabelle steht, und schickt nur geänderte Tage. Ein Apps Script ersetzt sie dort. Bricht etwas ab, holt der nächste Versuch es nach.
- **Nährwerte pro 100 g.** So lassen sich Mengen ändern, ohne die KI noch einmal zu fragen.
- **Gewichtstrend als lokale Regression** statt gleitendem Durchschnitt, der bei stetiger Abnahme hinterherhinkt.
- **Tests ohne Kosten.** Unit- und Ablauf-Tests laufen gegen nachgebaute Schnittstellen von OpenAI und Google, auch offline und auf 320 px Breite.

## Veröffentlichen

Im Projektordner im Terminal:

```
npm install
npx vercel login
npx vercel
npx vercel env add OPENAI_API_KEY production
npx vercel env add APP_ZUGANGSCODE production
npx vercel --prod
```

- `npx vercel` legt das Projekt an, die Vorgaben passen alle.
- `OPENAI_API_KEY`: am besten ein eigenes OpenAI-Projekt mit eigenem Key und niedrigem Monatslimit.
- `APP_ZUGANGSCODE`: denkst du dir aus, mindestens 8 Zeichen. Ohne ihn könnte jeder mit dem Link deine Tokens verbrauchen.
- Änderst du eine Variable, danach noch einmal `npx vercel --prod`.

## Google-Tabelle (freiwillig)

1. Eine Google-Tabelle anlegen, dort *Erweiterungen > Apps Script* öffnen und den Inhalt von `google/tabelle.gs` einfügen.
2. Die Funktion `einrichten` ausführen und den Zugriff erlauben. Im Protokoll steht danach der Schlüssel.
3. *Bereitstellen > Neue Bereitstellung > Web-App*, ausführen als *Ich*, Zugriff *Jeder*. Ohne den Schlüssel nimmt das Skript nichts an.
4. Adresse und Schlüssel als `TABELLE_URL` und `TABELLE_SCHLUESSEL` bei Vercel hinterlegen und neu veröffentlichen.
5. In der App unter *Ziel & Daten* die Übertragung einschalten.

Nach einer Änderung am Skript in Google eine neue Version derselben Bereitstellung veröffentlichen, sonst läuft die alte weiter.

## Aufs Handy

Die Adresse öffnen, die `npx vercel --prod` ausgibt.

- iPhone (Safari): Teilen, "Zum Home-Bildschirm". Erst danach einrichten, denn die installierte App hat einen eigenen Speicher.
- Android (Chrome): Menü, "App installieren".

## Lokal starten

`.env.example` als `.env` kopieren, ausfüllen, dann `npm run dev`.

## Tests

```
npm test
npx playwright install chromium
npm run test:e2e
```

Die Tests nutzen eine nachgebaute OpenAI-Schnittstelle und kosten nichts.

## Aufbau

- `server/analyze.ts`: Prompt, Zugangsschutz, Plausibilitätsprüfung der KI-Werte
- `server/schutz.ts`: Zugangscode und Limits für alle Endpunkte
- `server/tabelle.ts`, `google/tabelle.gs`, `src/lib/tabelle.ts`: Übertragung in die Google-Tabelle
- `shared/`: Datenformate zwischen App, Server und KI
- `src/lib/nutrition.ts`: Umsatzformel, Ziele, Trend, Rückrechnung des Verbrauchs
- `src/lib/history.ts`: Auswertung im Verlauf
- `src/screens/`: die Bildschirme

## Annahmen in der Rechnung

- Grundumsatz nach Mifflin-St Jeor, mal Aktivitätsfaktor 1,4 bis 1,85
- 1 kg Körpergewicht entspricht 7.700 kcal, Defizit höchstens 25 % des Bedarfs
- Untergrenze: Grundumsatz, mindestens 1.500 kcal (Männer) oder 1.200 kcal (Frauen)
- Eiweiß 1,6 g pro kg, Fett 30 % der Kalorien, der Rest Kohlenhydrate

Keine medizinische Beratung.
