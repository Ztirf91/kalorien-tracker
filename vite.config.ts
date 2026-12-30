/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { handleAnalyze } from './server/analyze.ts';
import { handleTabelle } from './server/tabelle.ts';

const ROUTEN: Record<string, (r: Request, e: NodeJS.ProcessEnv) => Promise<Response>> = { '/api/analyze': handleAnalyze, '/api/tabelle': handleTabelle };

/** Führt lokal denselben Servercode aus, der auf Vercel als Function läuft. */
function localApi(env: Record<string, string>): Plugin {
  const run = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const route = ROUTEN[req.url ?? ''];
    if (!route || req.method !== 'POST') return next();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const out = await route(
      new Request(`http://localhost${req.url}`, { method: 'POST', body: Buffer.concat(chunks), headers: req.headers as Record<string, string> }),
      { ...process.env, ...env },
    );
    res.statusCode = out.status;
    out.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(await out.text());
  };
  return {
    name: 'lokale-api',
    configureServer: (s) => void s.middlewares.use(run),
    configurePreviewServer: (s) => void s.middlewares.use(run),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    localApi(loadEnv(mode, process.cwd(), '')),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        id: '/',
        name: 'Kalorien-Tracker',
        short_name: 'Kalorien',
        description: 'Essen fotografieren, Makros sehen, Verlauf verstehen.',
        lang: 'de',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#2440C4',
        theme_color: '#2440C4',
        categories: ['health', 'food'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Mahlzeit eintragen', url: '/#/neu', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Gewicht eintragen', url: '/#/gewicht', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // Eingebettete data:-Schriften würde die Content-Security-Policy blockieren.
  build: { assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
}));
