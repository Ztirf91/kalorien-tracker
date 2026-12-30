export const n0 = (n: number) => Math.round(n).toLocaleString('de-DE', { useGrouping: 'always' } as Intl.NumberFormatOptions);
export const n1 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Akzeptiert Komma und Punkt. Leer oder ungültig ergibt undefined. */
export const parseNum = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$/.test(t)) return undefined;
  return Number(t);
};
export const uid = () => crypto.randomUUID();
