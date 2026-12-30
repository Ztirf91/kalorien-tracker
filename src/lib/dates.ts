/** Tage als lokale "JJJJ-MM-TT"-Schlüssel, damit Zeitzone und Zeitumstellung nichts verschieben. */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseDay = (k: string) => {
  const [y, m, d] = k.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
};
export const addDays = (k: string, n: number) => {
  const d = parseDay(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
export const lastDays = (n: number, end = dayKey()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
export const isDay = (k: string | undefined): k is string => !!k && /^\d{4}-\d{2}-\d{2}$/.test(k) && dayKey(parseDay(k)) === k;

export const dayName = (k: string, today = dayKey()) =>
  k === today ? 'Heute' : k === addDays(today, -1) ? 'Gestern' : parseDay(k).toLocaleDateString('de-DE', { weekday: 'long' });
export const shortDate = (k: string) => parseDay(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
export const longDate = (k: string) => parseDay(k).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
