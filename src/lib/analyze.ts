import type { Analysis } from '../../shared/schema';
import { blobToDataUrl } from './backup';
import { db } from './db';

export class AnalyzeError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

/** Verkleinert auf 1280 px und wirft dabei Metadaten wie den Aufnahmeort weg. */
export async function shrink(file: Blob, max = 1280): Promise<Blob> {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new AnalyzeError('bild', 'Dieses Bild lässt sich nicht öffnen. Nimm ein JPG oder PNG.'); }
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new AnalyzeError('bild', 'Das Bild ließ sich nicht verkleinern.'))), 'image/jpeg', 0.82));
}

export async function ruf(pfad: '/api/analyze' | '/api/tabelle', body: unknown, code: string, signal?: AbortSignal) {
  if (!navigator.onLine) throw new AnalyzeError('offline', 'Du bist gerade offline.');
  let res: Response;
  try {
    res = await fetch(pfad, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-zugangscode': encodeURIComponent(code) },
      body: JSON.stringify(body), signal: AbortSignal.any([AbortSignal.timeout(65_000), ...(signal ? [signal] : [])]),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new AnalyzeError('offline', 'Der Server ist nicht erreichbar. Prüf deine Verbindung.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new AnalyzeError(data?.fehler?.code ?? 'server', data?.fehler?.message ?? 'Der Server hat unerwartet geantwortet. Versuch es noch einmal.');
  return data;
}

export async function analyze(input: { bild?: Blob; text?: string }, signal?: AbortSignal): Promise<Analysis> {
  const code = (await db.settings.get('ich'))?.code;
  if (!code) throw new AnalyzeError('zugangscode', 'Für die Auswertung fehlt noch dein Zugangscode.');
  return ruf('/api/analyze', { bild: input.bild && (await blobToDataUrl(input.bild)), text: input.text?.trim() || undefined }, code, signal);
}
export const checkCode = (code: string) => ruf('/api/analyze', { pruefen: true }, code);
