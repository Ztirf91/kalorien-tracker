# Tellerblick

Kalorien-Tracker als PWA: Essen fotografieren, Mengen prüfen, Verlauf verstehen.

React 19, TypeScript, Vite, Tailwind, Dexie (IndexedDB), Workbox, Zod, OpenAI Responses API, Vercel Functions, Vitest, Playwright.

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
- `shared/schema.ts`: Datenformat zwischen App, Server und KI
- `src/lib/nutrition.ts`: Umsatzformel, Ziele, Trend, Rückrechnung des Verbrauchs
- `src/lib/history.ts`: Auswertung im Verlauf
- `src/screens/`: die Bildschirme

## Annahmen in der Rechnung

- Grundumsatz nach Mifflin-St Jeor, mal Aktivitätsfaktor 1,4 bis 1,85
- 1 kg Körpergewicht entspricht 7.700 kcal, Defizit höchstens 25 % des Bedarfs
- Untergrenze: Grundumsatz, mindestens 1.500 kcal (Männer) oder 1.200 kcal (Frauen)
- Eiweiß 1,6 g pro kg, Fett 30 % der Kalorien, der Rest Kohlenhydrate

Keine medizinische Beratung.
