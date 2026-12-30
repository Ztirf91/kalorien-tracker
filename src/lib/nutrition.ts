export interface Item {
  id: string;
  name: string;
  gramm: number;
  gramm_min?: number;
  gramm_max?: number;
  kcal_100: number;
  eiweiss_100: number;
  kohlenhydrate_100: number;
  fett_100: number;
  unsicher?: boolean;
  /** Zählt als Getränk, gramm steht dann für ml */
  getraenk?: boolean;
}
export interface Totals { kcal: number; eiweiss: number; kohlenhydrate: number; fett: number }
export const ZERO: Totals = { kcal: 0, eiweiss: 0, kohlenhydrate: 0, fett: 0 };

export const add = (a: Totals, b: Totals): Totals => ({
  kcal: a.kcal + b.kcal, eiweiss: a.eiweiss + b.eiweiss,
  kohlenhydrate: a.kohlenhydrate + b.kohlenhydrate, fett: a.fett + b.fett,
});
export const itemTotals = (i: Item, gramm = i.gramm): Totals => ({
  kcal: (i.kcal_100 * gramm) / 100, eiweiss: (i.eiweiss_100 * gramm) / 100,
  kohlenhydrate: (i.kohlenhydrate_100 * gramm) / 100, fett: (i.fett_100 * gramm) / 100,
});
export const sumItems = (items: Item[]) => items.reduce((t, i) => add(t, itemTotals(i)), ZERO);

/** Spanne aus den Mengenspannen. Fehler heben sich teils auf, daher Wurzel der Quadratsumme statt Addition. */
export function kcalRange(items: Item[]): [number, number] | null {
  if (!items.some((i) => i.gramm_min !== undefined)) return null;
  const mid = sumItems(items).kcal;
  let lo = 0, hi = 0;
  for (const i of items) {
    lo += (((i.gramm - (i.gramm_min ?? i.gramm)) * i.kcal_100) / 100) ** 2;
    hi += ((((i.gramm_max ?? i.gramm) - i.gramm) * i.kcal_100) / 100) ** 2;
  }
  const ten = (n: number) => Math.round(n / 10) * 10;
  const range: [number, number] = [ten(Math.max(0, mid - Math.sqrt(lo))), ten(mid + Math.sqrt(hi))];
  return range[1] - range[0] >= 30 ? range : null;
}

export type Slot = 'Frühstück' | 'Mittagessen' | 'Snack' | 'Abendessen';
export const SLOTS: Slot[] = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snack'];
export const slotFor = (d = new Date()): Slot => {
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= 4 && h < 10.5 ? 'Frühstück' : h >= 11 && h < 14.5 ? 'Mittagessen' : h >= 17 && h < 21.5 ? 'Abendessen' : 'Snack';
};

/* ---------- Ziele ---------- */
export interface Profile {
  geschlecht: 'm' | 'w' | 'x';
  alter: number;
  groesse: number;
  gewicht: number;
  zielgewicht: number;
  aktivitaet: 1.4 | 1.55 | 1.7 | 1.85;
  /** kg pro Woche */
  tempo: 0 | 0.25 | 0.5;
}
export interface Target extends Totals { ab: string }

export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
/** Grundumsatz nach Mifflin-St Jeor (1990) */
export const bmr = (p: Profile) =>
  10 * p.gewicht + 6.25 * p.groesse - 5 * p.alter + { m: 5, w: -161, x: -78 }[p.geschlecht];
export const tdee = (p: Profile) => bmr(p) * p.aktivitaet;
export const kcalFloor = (p: Profile) => Math.ceil(Math.max(bmr(p), { m: 1500, w: 1200, x: 1350 }[p.geschlecht]) / 10) * 10;
export const KCAL_PER_KG = 7700;

export function macrosFor(kcal: number, p: Profile): Omit<Totals, 'kcal'> {
  // Eiweiß nach Körpergewicht, bei höherem Gewicht gedeckelt auf das Gewicht bei BMI 27
  const ref = Math.min(p.gewicht, 27 * (p.groesse / 100) ** 2);
  const eiweiss = Math.round(Math.min(1.6 * ref, (0.35 * kcal) / 4) / 5) * 5;
  const fett = Math.round((0.3 * kcal) / 9);
  return { eiweiss, fett, kohlenhydrate: Math.max(0, Math.round((kcal - 4 * eiweiss - 9 * fett) / 4)) };
}

export interface Plan extends Totals { bedarf: number; tempo: number; gebremst: boolean; wochen: number | null }
export function plan(p: Profile): Plan {
  const bedarf = tdee(p);
  const losing = p.tempo > 0 && p.zielgewicht < p.gewicht && bmi(p.gewicht, p.groesse) >= 18.5;
  const wanted = losing ? (p.tempo * KCAL_PER_KG) / 7 : 0;
  const raw = bedarf - Math.min(wanted, bedarf * 0.25);
  const kcal = Math.round((losing ? Math.max(raw, Math.min(kcalFloor(p), bedarf)) : bedarf) / 10) * 10;
  const tempo = losing ? Math.max(0, ((bedarf - kcal) * 7) / KCAL_PER_KG) : 0;
  return {
    kcal, ...macrosFor(kcal, p), bedarf: Math.round(bedarf / 10) * 10, tempo,
    gebremst: losing && tempo < p.tempo - 0.03,
    wochen: tempo > 0.05 ? Math.ceil((p.gewicht - p.zielgewicht) / tempo) : null,
  };
}

export function profileErrors(p: Partial<Profile>) {
  const e: Partial<Record<keyof Profile, string>> = {};
  const within = (v: number | undefined, a: number, b: number) => v !== undefined && Number.isFinite(v) && v >= a && v <= b;
  if (!within(p.alter, 1, 110)) e.alter = 'Alter in Jahren angeben';
  else if (p.alter! < 18) e.alter = 'Die Zielberechnung gilt nur für Erwachsene ab 18';
  if (!within(p.groesse, 130, 230)) e.groesse = 'Größe zwischen 130 und 230 cm angeben';
  if (!within(p.gewicht, 35, 350)) e.gewicht = 'Gewicht zwischen 35 und 350 kg angeben';
  if (p.tempo === 0) return e;
  if (!within(p.zielgewicht, 35, 350)) e.zielgewicht = 'Zielgewicht in kg angeben';
  else if (!e.groesse && bmi(p.zielgewicht!, p.groesse!) < 18.5)
    e.zielgewicht = `Das wäre Untergewicht. Für deine Größe sind mindestens ${Math.ceil(18.5 * (p.groesse! / 100) ** 2)} kg gesund.`;
  else if (!e.gewicht && p.zielgewicht! >= p.gewicht!) e.zielgewicht = 'Das Zielgewicht muss unter deinem jetzigen Gewicht liegen';
  return e;
}

/** Gilt an einem Tag: das letzte Ziel, das bis dahin gesetzt war. Vor dem ersten Ziel gilt das erste. */
export const targetFor = (day: string, targets: Target[]): Target | undefined => {
  const sorted = [...targets].sort((a, b) => a.ab.localeCompare(b.ab));
  return sorted.findLast((t) => t.ab <= day) ?? sorted[0];
};

/* ---------- Verlauf ---------- */
export interface Weight { datum: string; kg: number }
const dayNo = (k: string) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8)) / 86_400_000;

/**
 * Geglätteter Trend: gewichtete lokale Gerade (Gauß-Fenster, 6 Tage). Anders als ein gleitender
 * Durchschnitt hinkt sie bei stetiger Abnahme nicht hinterher. Der Dämpfer hält sie bei wenigen Werten ruhig.
 */
export function weightTrend(weights: Weight[]): Weight[] {
  const pts = [...weights].sort((a, b) => a.datum.localeCompare(b.datum)).map((w) => ({ ...w, x: dayNo(w.datum) }));
  return pts.map((p) => {
    let sw = 0, sx = 0, sy = 0;
    const ws = pts.map((q) => Math.exp(-(((q.x - p.x) / 6) ** 2) / 2));
    pts.forEach((q, i) => { sw += ws[i]!; sx += ws[i]! * q.x; sy += ws[i]! * q.kg; });
    const mx = sx / sw, my = sy / sw;
    let num = 0, den = 25;
    pts.forEach((q, i) => { num += ws[i]! * (q.x - mx) * (q.kg - my); den += ws[i]! * (q.x - mx) ** 2; });
    return { datum: p.datum, kg: my + (num / den) * (p.x - mx) };
  });
}

export function slopePerDay(weights: Weight[]): number {
  const n = weights.length;
  const xs = weights.map((w) => dayNo(w.datum));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = weights.reduce((a, w) => a + w.kg, 0) / n;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return den === 0 ? 0 : weights.reduce((a, w, i) => a + (xs[i]! - mx) * (w.kg - my), 0) / den;
}

/**
 * Rechnet aus Waage und Tagebuch zurück, wie viele eingetragene Kalorien das Gewicht halten würden.
 * Gleicht damit auch aus, dass Fotos systematisch zu niedrig oder zu hoch geschätzt werden.
 */
export function measuredNeed(intake: Map<string, number>, weights: Weight[], today: string) {
  const from = dayNo(today) - 28;
  const w = weights.filter((x) => dayNo(x.datum) > from && x.datum <= today);
  const days = [...intake].filter(([d, k]) => dayNo(d) > from && d < today && k > 0);
  const span = w.length ? Math.max(...w.map((x) => dayNo(x.datum))) - Math.min(...w.map((x) => dayNo(x.datum))) : 0;
  if (w.length < 6 || days.length < 14 || span < 14) return null;
  const avg = days.reduce((a, [, k]) => a + k, 0) / days.length;
  const perWeek = slopePerDay(w) * 7;
  return { bedarf: Math.round((avg - (perWeek * KCAL_PER_KG) / 7) / 10) * 10, perWeek, avg: Math.round(avg), tage: days.length };
}
