import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { handleAnalyze } from '../../server/analyze';
import { resetLimits } from '../../server/schutz';
// @ts-expect-error reine JS-Hilfe
import { last, mock } from '../mock-openai.mjs';

const CODE = 'grüner-teller';
const env = { OPENAI_API_KEY: 'sk-geheim', APP_ZUGANGSCODE: CODE, OPENAI_BASE_URL: 'http://127.0.0.1:4998/v1' } as NodeJS.ProcessEnv;
const post = async (body: unknown, code = CODE, e = env, ip = '1.1.1.1') => {
  const r = await handleAnalyze(new Request('http://x/api/analyze', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-zugangscode': encodeURIComponent(code), 'x-forwarded-for': ip } }), e);
  return { status: r.status, body: await r.json() };
};
const bild = 'data:image/jpeg;base64,/9j/4AAQ';
let s: Server;
beforeAll(async () => { s = await mock(4998); });
afterAll(() => { s.close(); });
beforeEach(resetLimits);

describe('Auswertung', () => {
  it('schickt Foto und Text korrekt und speichert nichts bei OpenAI', async () => {
    const r = await post({ bild, text: 'mit Schmand' });
    expect(r.status).toBe(200);
    expect(r.body.positionen).toHaveLength(3);
    expect(last.body).toMatchObject({ model: 'gpt-6.1-terra', store: false, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', strict: true } } });
    expect(last.body.input[0].content[1]).toMatchObject({ type: 'input_image', image_url: bild });
  });
  it('JSON-Schema erfüllt die Regeln des strikten Modus', async () => {
    await post({ text: 'Reis' });
    const walk = (n: any): void => {
      if (!n || typeof n !== 'object') return;
      if (n.type === 'object') { expect(n.additionalProperties).toBe(false); expect([...n.required].sort()).toEqual(Object.keys(n.properties).sort()); }
      Object.values(n).forEach(walk);
    };
    walk(last.body.text.format.schema);
  });
  it('korrigiert unmögliche KI-Werte, lässt Alkohol in Ruhe', async () => {
    const { body } = await post({ text: '#wirr' });
    const [a, w] = body.positionen;
    expect(a.kcal_100).toBe(126); expect(a.unsicher).toBe(true);
    expect(a.gramm).toBe(1); expect(a.gramm_min).toBeLessThanOrEqual(a.gramm); expect(a.gramm_max).toBeGreaterThanOrEqual(a.gramm);
    expect(w.kcal_100).toBe(83);
  });
  it.each([['#leer', 422, 'kein_essen'], ['#401', 502, 'openai_key'], ['#429', 502, 'openai_limit'], ['#500', 502, 'ki']])('Fehlerfall %s', async (text, status, code) => {
    const r = await post({ text });
    expect(r.status).toBe(status); expect(r.body.fehler.code).toBe(code);
    expect(JSON.stringify(r.body)).not.toContain('sk-geheim');
  });
});

describe('Schutz', () => {
  it('ohne Einrichtung oder mit zu kurzem Code geschlossen', async () => {
    expect((await post({ text: 'x' }, CODE, { ...env, OPENAI_API_KEY: '' })).status).toBe(503);
    expect((await post({ text: 'x' }, '', { ...env, APP_ZUGANGSCODE: '' })).status).toBe(503);
    expect((await post({ text: 'x' }, 'kurz', { ...env, APP_ZUGANGSCODE: 'kurz' })).status).toBe(503);
  });
  it('falscher Code: abgelehnt, ohne OpenAI zu berühren, nach 10 Versuchen gebremst', async () => {
    last.body = null;
    for (let i = 0; i < 10; i++) expect((await post({ text: 'x' }, 'falsch')).status).toBe(401);
    expect((await post({ text: 'x' }, 'falsch')).status).toBe(429);
    expect((await post({ text: 'x' }, 'falsch', env, '2.2.2.2')).status).toBe(401);
    expect(last.body).toBeNull();
    expect((await post({ pruefen: true })).status).toBe(200);
  });
  it('lehnt kaputte Anfragen ab', async () => {
    for (const b of ['{', {}, { text: '  ' }, { bild: 'https://boese.example/x.jpg' }, { bild: 'data:text/html;base64,AAAA' }, { text: 'x'.repeat(601) }, null]) expect((await post(b)).status).toBe(400);
  });
  it('höchstens 40 Auswertungen pro Stunde', async () => {
    for (let i = 0; i < 40; i++) expect((await post({ text: 'Reis' })).status).toBe(200);
    expect((await post({ text: 'Reis' })).status).toBe(429);
  });
});
