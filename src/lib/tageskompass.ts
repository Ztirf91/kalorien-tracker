import type { Meal } from './db';
import { dayKey, lastDays } from './dates';
import { sumItems } from './nutrition';

/**
 * Übergabe an den Tageskompass: nur Tagessummen der letzten 7 Tage, keine Mahlzeiten, keine Fotos.
 * Das Format ist mit dem Tageskompass vereinbart, "typ" behält deshalb den früheren Namen der App.
 */
export function tageskompass(meals: Meal[], vollstaendig: Iterable<string>, today = dayKey()) {
  const markiert = new Set(vollstaendig);
  const tage = lastDays(7, today).flatMap((datum) => {
    const alle = meals.filter((m) => m.datum === datum), fertig = alle.filter((m) => !m.offen);
    if (!fertig.length) return [];
    const s = sumItems(fertig.flatMap((m) => m.items));
    return [{
      datum, kcal: Math.round(s.kcal), eiweiss_g: Math.round(s.eiweiss), kohlenhydrate_g: Math.round(s.kohlenhydrate), fett_g: Math.round(s.fett),
      vollstaendig: markiert.has(datum) && fertig.length === alle.length,
    }];
  });
  return { typ: 'tellerblick', v: 1, tage };
}
