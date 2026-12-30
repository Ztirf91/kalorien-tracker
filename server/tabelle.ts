import { TabellenAnfrage } from '../shared/tabelle.js';
import { abgelehnt, allow, fail, json } from './schutz.js';

/** Reicht geprüfte Daten an das Google-Skript weiter. Speichert und protokolliert selbst nichts davon. */
export async function handleTabelle(req: Request, env: NodeJS.ProcessEnv = process.env, holen: typeof fetch = fetch): Promise<Response> {
  const code = env.APP_ZUGANGSCODE ?? '', url = env.TABELLE_URL ?? '', schluessel = env.TABELLE_SCHLUESSEL ?? '';
  if (code.length < 8) return fail(503, 'einrichtung', 'Der Server ist noch nicht eingerichtet: APP_ZUGANGSCODE fehlt.');
  const nein = abgelehnt(req, code);
  if (nein) return nein;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) || schluessel.length < 32)
    return fail(503, 'einrichtung', 'Die Google-Tabelle ist noch nicht eingerichtet: TABELLE_URL oder TABELLE_SCHLUESSEL fehlt.');

  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, 'anfrage', 'Die Anfrage war unvollständig.'); }
  const parsed = TabellenAnfrage.safeParse(body);
  if (!parsed.success) return fail(400, 'anfrage', 'Diese Einträge passen nicht in die Tabelle.');
  if (!allow('tabelle', 200, 60 * 60_000)) return fail(429, 'gebremst', 'Zu viele Übertragungen in einer Stunde. Es geht später von selbst weiter.');

  try {
    // Schlüssel im Inhalt statt in der Adresse, damit er in keinem Protokoll landet.
    const res = await holen(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...parsed.data, schluessel }), signal: AbortSignal.timeout(50_000) });
    const out = (await res.json().catch(() => null)) as { ok?: boolean; fehler?: string; angaben?: unknown } | null;
    if (res.ok && out?.ok) return json(200, { ok: true, ...(out.angaben ? { angaben: out.angaben } : {}) });
    if (out?.fehler === 'schluessel') return fail(502, 'tabelle_schluessel', 'Google lehnt den Tabellen-Schlüssel ab. Prüf TABELLE_SCHLUESSEL in Vercel.');
    console.error('Tabelle', res.status, out?.fehler ?? 'keine JSON-Antwort');
    return fail(502, 'tabelle', out ? 'Die Tabelle ist gerade beschäftigt. Es geht später von selbst weiter.' : 'Google hat die Übertragung nicht angenommen. Prüf, ob das Skript als Web-App für „Jeder“ bereitgestellt ist.');
  } catch (e) {
    console.error('Tabelle', e instanceof Error ? e.name : 'unbekannt');
    return fail(504, 'tabelle', 'Google ist gerade nicht erreichbar. Es geht später von selbst weiter.');
  }
}
