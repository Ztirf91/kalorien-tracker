import { describe, expect, it } from 'vitest';
import { addDays, dayKey, daysBetween, isDay, lastDays } from '../../src/lib/dates';
import { parseNum } from '../../src/lib/format';
import { bmi, bmr, kcalFloor, kcalRange, macrosFor, measuredNeed, plan, profileErrors, slotFor, sumItems, targetFor, tdee, weightTrend, type Item, type Profile } from '../../src/lib/nutrition';

const P: Profile = { geschlecht: 'm', alter: 30, groesse: 180, gewicht: 90, zielgewicht: 80, aktivitaet: 1.4, tempo: 0.5 };
const I = (o: Partial<Item> = {}): Item => ({ id: 'a', name: 'x', gramm: 200, kcal_100: 130, eiweiss_100: 2.7, kohlenhydrate_100: 28, fett_100: 0.3, ...o });

describe('Umsatz und Ziel', () => {
  it('Mifflin-St Jeor, von Hand gerechnet', () => {
    expect(bmr(P)).toBe(900 + 1125 - 150 + 5);
    expect(bmr({ ...P, geschlecht: 'w' })).toBe(1714);
    expect(tdee(P)).toBeCloseTo(2632);
  });
  it('0,5 kg pro Woche sind 550 kcal Defizit', () => {
    const z = plan(P);
    expect(z.bedarf - z.kcal).toBe(550);
    expect(z.gebremst).toBe(false);
    expect(z.wochen).toBe(20);
  });
  it('Makros ergeben zusammen das Kalorienziel', () => {
    for (const k of [1500, 1800, 2200, 3000]) {
      const m = macrosFor(k, P);
      expect(Math.abs(4 * m.eiweiss + 4 * m.kohlenhydrate + 9 * m.fett - k)).toBeLessThanOrEqual(5);
    }
  });
  it('nie unter die Untergrenze, nie über den Bedarf, für alle Körper', () => {
    for (const geschlecht of ['m', 'w', 'x'] as const) for (const gewicht of [45, 60, 90, 150, 220]) for (const alter of [18, 45, 90])
      for (const groesse of [145, 170, 200]) for (const aktivitaet of [1.4, 1.85] as const) for (const tempo of [0.25, 0.5] as const) {
        const p: Profile = { geschlecht, gewicht, alter, groesse, aktivitaet, tempo, zielgewicht: gewicht - 5 };
        const z = plan(p);
        expect(z.kcal).toBeGreaterThanOrEqual(Math.min(kcalFloor(p), tdee(p)) - 5);
        expect(z.kcal).toBeLessThanOrEqual(tdee(p) + 5);
        expect(z.kohlenhydrate).toBeGreaterThanOrEqual(0);
        expect(z.wochen === null || z.wochen > 0).toBe(true);
      }
  });
  it('bei Untergewicht und beim Halten gibt es kein Defizit', () => {
    const low: Profile = { ...P, gewicht: 55, zielgewicht: 50 };
    expect(bmi(55, 180)).toBeLessThan(18.5);
    expect(plan(low).tempo).toBe(0);
    expect(plan({ ...P, tempo: 0 }).kcal).toBe(2630);
  });
  it('prüft Eingaben', () => {
    expect(profileErrors(P)).toEqual({});
    expect(profileErrors({ ...P, alter: 16 }).alter).toMatch(/18/);
    expect(profileErrors({ ...P, zielgewicht: 55 }).zielgewicht).toMatch(/60 kg/);
    expect(profileErrors({ ...P, zielgewicht: 95 }).zielgewicht).toBeTruthy();
    expect(profileErrors({ ...P, zielgewicht: undefined }).zielgewicht).toBeTruthy();
    expect(profileErrors({ ...P, tempo: 0, zielgewicht: undefined })).toEqual({});
  });
  it('alte Tage behalten ihr damaliges Ziel', () => {
    const t = [{ ab: '2026-12-10', kcal: 1800 }, { ab: '2026-12-01', kcal: 2000 }].map((x) => ({ ...x, eiweiss: 1, kohlenhydrate: 1, fett: 1 }));
    expect(targetFor('2026-12-09', t)!.kcal).toBe(2000);
    expect(targetFor('2026-12-10', t)!.kcal).toBe(1800);
    expect(targetFor('2026-11-01', t)!.kcal).toBe(2000);
    expect(targetFor('2026-11-01', [])).toBeUndefined();
  });
});

describe('Mahlzeiten', () => {
  it('rechnet Mengen auf Portionen um', () => {
    const s = sumItems([I(), I({ gramm: 50, kcal_100: 400, eiweiss_100: 10, kohlenhydrate_100: 0, fett_100: 40 })]);
    expect(s.kcal).toBeCloseTo(460); expect(s.eiweiss).toBeCloseTo(10.4); expect(s.kohlenhydrate).toBeCloseTo(56); expect(s.fett).toBeCloseTo(20.6);
  });
  it('Spanne umschließt den Wert, verschwindet bei exakten Mengen', () => {
    const [lo, hi] = kcalRange([I({ gramm_min: 150, gramm_max: 260 })])!;
    expect([lo, hi]).toEqual([200, 340]);
    expect(kcalRange([I({ gramm_min: 200, gramm_max: 200 })])).toBeNull();
    expect(kcalRange([I()])).toBeNull();
  });
  it('Tageszeiten', () => {
    const at = (h: number, m = 0) => slotFor(new Date(2026, 0, 1, h, m));
    expect([at(7), at(12), at(15), at(19), at(23), at(2)]).toEqual(['Frühstück', 'Mittagessen', 'Snack', 'Abendessen', 'Snack', 'Snack']);
  });
});

describe('Gewicht', () => {
  const need = (tagesKcal: number, kgProWoche: number, n = 28, wiege = 1) => {
    const today = '2026-12-30';
    const days = lastDays(n + 1, today).slice(0, -1);
    return measuredNeed(new Map(days.map((d) => [d, tagesKcal])), days.filter((_, i) => i % wiege === 0).map((datum, i) => ({ datum, kg: 90 + (kgProWoche / 7) * i * wiege })), today);
  };
  it('findet den wahren Verbrauch aus Tagebuch und Waage', () => {
    expect(need(2000, -0.5)!.bedarf).toBe(2550);
    expect(need(2500, 0)!.bedarf).toBe(2500);
    expect(need(2000, -0.5, 28, 3)!.bedarf).toBe(2550);
  });
  it('schweigt bei zu wenig Daten', () => { expect(need(2000, -0.5, 10)).toBeNull(); expect(need(2000, -0.5, 28, 7)).toBeNull(); });
  it('Trend hinkt bei stetiger Abnahme nicht hinterher', () => {
    const w = lastDays(60, '2026-12-30').map((datum, i) => ({ datum, kg: 90 - i * 0.07 }));
    weightTrend(w).forEach((t, i) => expect(Math.abs(t.kg - w[i]!.kg)).toBeLessThan(0.06));
  });
  it('Trend dämpft Ausreißer und verträgt Lücken', () => {
    const t = weightTrend([{ datum: '2026-12-01', kg: 90 }, { datum: '2026-12-02', kg: 93 }]);
    expect(t[1]!.kg).toBeGreaterThan(90.5); expect(t[1]!.kg).toBeLessThan(92.5);
    expect(weightTrend([{ datum: '2026-10-01', kg: 90 }, { datum: '2026-12-01', kg: 80 }])[1]!.kg).toBeCloseTo(80, 0);
  });
});

describe('Datum und Zahlen', () => {
  it('Zeitumstellung und Jahreswechsel', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29'); expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26'); expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(new Set(lastDays(90, '2026-11-10')).size).toBe(90);
  });
  it('kurz nach Mitternacht zählt der neue Tag', () => expect(dayKey(new Date(2026, 11, 31, 0, 5))).toBe('2026-12-31'));
  it('erkennt ungültige Tage', () => { expect(isDay('2026-02-30')).toBe(false); expect(isDay('x')).toBe(false); expect(isDay('2026-02-28')).toBe(true); });
  it('versteht Komma', () => { expect(parseNum('82,5')).toBe(82.5); expect(parseNum('82.5')).toBe(82.5); expect(parseNum('')).toBeUndefined(); expect(parseNum('1e9')).toBeUndefined(); expect(parseNum('-3')).toBeUndefined(); });
});
