import type { Meal } from './db';
import { dayKey, parseDay } from './dates';
import { n0 } from './format';
import { getraenkeKcal } from './getraenke';
import { add, itemTotals, sumItems, targetFor, ZERO, type Target, type Totals } from './nutrition';

export function summarize(meals: Meal[], targets: Target[], days: string[], today = dayKey()) {
  const by = new Map<string, Meal[]>();
  for (const m of meals) if (!m.offen) by.set(m.datum, [...(by.get(m.datum) ?? []), m]);
  const tage = days.map((datum) => ({ datum, ...sumItems((by.get(datum) ?? []).flatMap((m) => m.items)) }));
  // Der laufende Tag ist unvollständig und zählt erst ab morgen, außer es gibt noch keinen anderen.
  const fertig = tage.filter((d) => d.kcal > 0 && d.datum !== today);
  const voll = fertig.length ? fertig : tage.filter((d) => d.kcal > 0);
  const erster = tage.findIndex((d) => d.kcal > 0);
  const moeglich = tage.slice(Math.max(0, erster)).filter((d) => !fertig.length || d.datum !== today).length;
  const n = voll.length;
  const total = voll.reduce<Totals>((t, d) => add(t, d), ZERO);
  const schnitt: Totals = n ? { kcal: total.kcal / n, eiweiss: total.eiweiss / n, kohlenhydrate: total.kohlenhydrate / n, fett: total.fett / n } : ZERO;

  const src = new Map<string, { name: string; kcal: number }>();
  const slots = new Map<string, number>();
  const zaehlt = new Set(voll.map((d) => d.datum));
  for (const m of meals) {
    if (m.offen || !zaehlt.has(m.datum)) continue;
    for (const i of m.items) {
      const k = i.name.trim().toLowerCase(), kcal = itemTotals(i).kcal;
      src.set(k, { name: src.get(k)?.name ?? i.name.trim(), kcal: (src.get(k)?.kcal ?? 0) + kcal });
      slots.set(m.slot, (slots.get(m.slot) ?? 0) + kcal);
    }
  }
  const quellen = [...src.values()].filter((q) => q.kcal > 0).sort((a, b) => b.kcal - a.kcal).slice(0, 6);

  const auffaellig: string[] = [];
  if (n) {
    const rel = voll.map((d) => { const z = targetFor(d.datum, targets); return z ? d.kcal / z.kcal : 1; });
    const nah = rel.filter((r) => r >= 0.9 && r <= 1.1).length;
    auffaellig.push(`An ${nah} von ${n} ${n === 1 ? 'Tag' : 'Tagen'} lagst du nah am Ziel (höchstens 10 % Abweichung).`);
    const prot = voll.filter((d) => { const z = targetFor(d.datum, targets); return z && d.eiweiss >= 0.9 * z.eiweiss; }).length;
    auffaellig.push(`Dein Eiweißziel hast du an ${prot} von ${n} ${n === 1 ? 'Tag' : 'Tagen'} erreicht.`);
    const we = voll.filter((d) => [0, 6].includes(parseDay(d.datum).getDay())), wt = voll.filter((d) => ![0, 6].includes(parseDay(d.datum).getDay()));
    if (we.length >= 2 && wt.length >= 3) {
      const avg = (l: typeof voll) => l.reduce((a, d) => a + d.kcal, 0) / l.length;
      const diff = avg(we) - avg(wt);
      if (Math.abs(diff) >= 150) auffaellig.push(`Am Wochenende isst du im Schnitt ${n0(Math.abs(diff))} kcal ${diff > 0 ? 'mehr' : 'weniger'} als unter der Woche.`);
    }
    const [slot, kcal] = [...slots].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (slot && total.kcal > 0) auffaellig.push(`Die meisten Kalorien kommen aus ${{ Frühstück: 'dem Frühstück', Mittagessen: 'dem Mittagessen', Abendessen: 'dem Abendessen', Snack: 'Snacks' }[slot]} (${Math.round((kcal! / total.kcal) * 100)} %).`);
    const getrunken = getraenkeKcal(meals.filter((m) => !m.offen && zaehlt.has(m.datum)).flatMap((m) => m.items));
    if (getrunken / n >= 1) auffaellig.push(`Aus Getränken kommen im Schnitt ${n0(getrunken / n)} kcal am Tag, das sind ${Math.round((getrunken / total.kcal) * 100)} % deiner Kalorien.`);
    if (rel.filter((r) => r < 0.7).length >= 3) auffaellig.push('An mehreren Tagen stehen sehr wenige Kalorien. Entweder fehlen Mahlzeiten, oder du isst zu wenig. Auf Dauer hält das kaum jemand durch.');
  }
  return { tage, schnitt, eingetragen: n, moeglich, ohneHeute: fertig.length > 0 && tage.at(-1)?.datum === today && tage.at(-1)!.kcal > 0, quellen, auffaellig };
}
