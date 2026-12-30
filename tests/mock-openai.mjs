// Nachgebaute OpenAI-Schnittstelle: prüft die Anfrage und antwortet je nach Beschreibung.
import { createServer } from 'node:http';
export const item = (o) => ({ name: 'Reis, gekocht', gramm: 200, gramm_min: 150, gramm_max: 260, kcal_100: 130, eiweiss_100: 2.7, kohlenhydrate_100: 28, fett_100: 0.3, alkohol: false, getraenk: false, unsicher: false, ...o });
export const CHILI = [item({}), item({ name: 'Chili con Carne', gramm: 300, gramm_min: 230, gramm_max: 380, kcal_100: 110, eiweiss_100: 8, kohlenhydrate_100: 8, fett_100: 5 }), item({ name: 'Öl zum Braten', gramm: 10, gramm_min: 0, gramm_max: 20, kcal_100: 884, eiweiss_100: 0, kohlenhydrate_100: 0, fett_100: 100, unsicher: true })];
export const last = { body: null };
export function mock(port) {
  return new Promise((ok) => {
    const s = createServer(async (req, res) => {
      let raw = '';
      for await (const c of req) raw += c;
      if (req.url === '/') return res.end('ok');
      const b = (last.body = JSON.parse(raw));
      const t = b.input[0].content[0].text;
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (t.includes('#401')) return send(401, { error: { message: 'bad key sk-geheim', code: 'invalid_api_key' } });
      if (t.includes('#429')) return send(429, { error: { message: 'quota', code: 'insufficient_quota' } });
      if (t.includes('#500')) return send(500, { error: { message: 'x' } });
      let out = { ist_essen: true, titel: 'Chili mit Reis', positionen: CHILI, rueckfrage: t.includes('Schmand') ? null : { frage: 'Ist Schmand dabei?', antworten: ['Ja, ein Klecks', 'Nein'] } };
      if (t.includes('Schmand dabei? Ja')) out.positionen = [...CHILI, item({ name: 'Schmand', gramm: 30, gramm_min: 20, gramm_max: 40, kcal_100: 240, eiweiss_100: 2.5, kohlenhydrate_100: 3.5, fett_100: 24 })];
      if (t.includes('#leer')) out = { ist_essen: false, titel: '', positionen: [], rueckfrage: null };
      if (t.includes('#wirr')) out.positionen = [item({ kcal_100: 5000, gramm: -5, gramm_min: 90, gramm_max: 10 }), item({ name: 'Wein', kcal_100: 83, eiweiss_100: 0.1, kohlenhydrate_100: 2.6, fett_100: 0, alkohol: true, getraenk: true })];
      setTimeout(() => send(200, { id: 'r', object: 'response', created_at: 1, status: 'completed', model: b.model, output: [{ id: 'm', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(out), annotations: [] }] }] }), Number(process.env.MOCK_DELAY ?? 0));
    });
    s.listen(port, '127.0.0.1', () => ok(s));
  });
}
if (process.argv[1] === import.meta.filename) await mock(4999);
