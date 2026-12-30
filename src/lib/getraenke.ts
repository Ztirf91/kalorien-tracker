import type { Meal } from './db';
import { n0, uid } from './format';
import { itemTotals, type Item } from './nutrition';

export interface Getraenk { name: string; kcal: number; e: number; k: number; f: number; groessen: number[]; standard: number }
/** Richtwerte pro 100 ml. Bei Alkohol stecken die meisten Kalorien im Alkohol selbst, nicht in den Makros. */
export const GETRAENKE: Getraenk[] = [
  { name: 'Bier', kcal: 42, e: 0.5, k: 3.1, f: 0, groessen: [330, 500, 1000], standard: 500 },
  { name: 'Radler', kcal: 40, e: 0.2, k: 6.2, f: 0, groessen: [330, 500, 1000], standard: 500 },
  { name: 'Bier, alkoholfrei', kcal: 25, e: 0.4, k: 5.3, f: 0, groessen: [330, 500, 1000], standard: 500 },
  { name: 'Wein', kcal: 80, e: 0.1, k: 2.6, f: 0, groessen: [100, 200, 250], standard: 200 },
  { name: 'Weinschorle', kcal: 40, e: 0.1, k: 1.3, f: 0, groessen: [200, 250, 500], standard: 250 },
  { name: 'Sekt', kcal: 80, e: 0.2, k: 3.5, f: 0, groessen: [100, 200], standard: 100 },
  { name: 'Aperol Spritz', kcal: 80, e: 0.1, k: 9, f: 0, groessen: [200, 300], standard: 200 },
  { name: 'Cocktail', kcal: 95, e: 0.2, k: 12, f: 0, groessen: [200, 300, 400], standard: 300 },
  { name: 'Gin Tonic', kcal: 67, e: 0, k: 7, f: 0, groessen: [200, 250, 300], standard: 250 },
  { name: 'Schnaps', kcal: 222, e: 0, k: 0, f: 0, groessen: [20, 40], standard: 20 },
  { name: 'Cola oder Limo', kcal: 42, e: 0, k: 10.5, f: 0, groessen: [200, 330, 500], standard: 330 },
  { name: 'Saft', kcal: 46, e: 0.4, k: 10.5, f: 0, groessen: [200, 300, 500], standard: 200 },
  { name: 'Saftschorle', kcal: 26, e: 0.2, k: 6, f: 0, groessen: [200, 300, 500], standard: 300 },
  { name: 'Milchkaffee', kcal: 40, e: 2.2, k: 3.2, f: 2, groessen: [200, 300, 400], standard: 300 },
];

export const menge = (ml: number) => (ml < 100 ? `${ml / 10} cl` : `${(ml / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} l`);
export const trinkKcal = (g: Getraenk, ml: number, anzahl = 1) => (g.kcal * ml * anzahl) / 100;
export const trinkTitel = (g: Getraenk, ml: number, anzahl: number) => `${anzahl > 1 ? `${anzahl} × ` : ''}${g.name}, ${menge(ml)}`;
export const trinkItem = (g: Getraenk, ml: number, anzahl: number): Item => ({ id: uid(), name: g.name, gramm: ml * anzahl, kcal_100: g.kcal, eiweiss_100: g.e, kohlenhydrate_100: g.k, fett_100: g.f, getraenk: true });

export const getraenkeKcal = (items: Item[]) => items.reduce((s, i) => s + (i.getraenk ? itemTotals(i).kcal : 0), 0);
export const nurGetraenke = (m: Meal) => m.items.length > 0 && m.items.every((i) => i.getraenk);
/** Klartext für die Tabelle, z. B. "Bier 500 ml" */
export const getraenkeText = (items: Item[]) => items.filter((i) => i.getraenk).map((i) => `${i.name} ${n0(i.gramm)} ml`).join(', ');
