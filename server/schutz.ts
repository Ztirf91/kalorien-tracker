import { createHash, timingSafeEqual } from 'node:crypto';

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
export const fail = (status: number, code: string, message: string) => json(status, { fehler: { code, message } });

/** Kopfzeilen sind nur ASCII, der Code darf aber Umlaute enthalten. */
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

const sameSecret = (a: string, b: string) => {
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

/** Bremst pro Serverinstanz. Die harte Kostengrenze gehört ins OpenAI-Projektlimit. */
const hits = new Map<string, number[]>();
export function allow(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 500) hits.delete(hits.keys().next().value!);
  return true;
}
export const resetLimits = () => hits.clear();

/** Gibt die Ablehnung zurück oder null, wenn der Zugangscode stimmt. Falsche Versuche zählen für alle Endpunkte zusammen. */
export function abgelehnt(req: Request, code: string): Response | null {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'lokal';
  if (sameSecret(decode(req.headers.get('x-zugangscode') ?? ''), code)) return null;
  if (!allow(`falsch:${ip}`, 10, 15 * 60_000)) return fail(429, 'gebremst', 'Zu viele falsche Codes. Versuch es in 15 Minuten wieder.');
  return fail(401, 'zugangscode', 'Der Zugangscode stimmt nicht.');
}
