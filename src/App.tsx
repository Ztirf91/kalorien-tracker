import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, ChartColumn, Scale, SlidersHorizontal } from 'lucide-react';
import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { db, raeumeFotosAuf } from './lib/db';
import { useRoute } from './lib/route';
import { beobachte } from './lib/tabelle';
import { hideToast, useToast } from './lib/toast';
import { EditMeal } from './screens/EditMeal';
import { History } from './screens/History';
import { NewMeal } from './screens/NewMeal';
import { Onboarding } from './screens/Onboarding';
import { ProfileScreen } from './screens/Profile';
import { Today } from './screens/Today';
import { Trinken } from './screens/Trinken';
import { WeightScreen } from './screens/Weight';

const TABS = [
  { id: 'heute', label: 'Tagebuch', icon: CalendarDays },
  { id: 'verlauf', label: 'Verlauf', icon: ChartColumn },
  { id: 'gewicht', label: 'Gewicht', icon: Scale },
  { id: 'profil', label: 'Ziel & Daten', icon: SlidersHorizontal },
];

function Toasts({ tief }: { tief: boolean }) {
  const t = useToast();
  const { needRefresh: [neu], updateServiceWorker } = useRegisterSW();
  // Nur auf den Hauptseiten anbieten, damit ein Neuladen keine halbe Eingabe verwirft.
  const show = t ?? (neu && !tief ? { text: 'Eine neue Version ist da.', aktion: { label: 'Neu laden', run: () => updateServiceWorker(true) } } : null);
  return (
    <div aria-live="polite" className={`pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-md px-4 ${tief ? 'bottom-24' : 'bottom-[calc(84px+env(safe-area-inset-bottom))]'}`}>
      {show && (
        <div className="pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-full bg-tinte py-1 pr-2 pl-4 text-white">
          <span>{show.text}</span>
          {show.aktion && <button className="min-h-11 rounded-full px-3 font-semibold underline underline-offset-4" onClick={() => { const { run } = show.aktion!; hideToast(); void run(); }}>{show.aktion.label}</button>}
        </div>
      )}
    </div>
  );
}

export function App() {
  const { seite, arg } = useRoute();
  const settings = useLiveQuery(async () => (await db.settings.get('ich')) ?? null, []);
  useEffect(() => {
    scrollTo(0, 0);
    if (['neu', 'mahlzeit', 'trinken'].includes(seite)) hideToast(); // darf dort keine Taste verdecken
  }, [seite, arg]);
  useEffect(() => beobachte(), []);
  useEffect(() => { raeumeFotosAuf().catch(() => {}); }, []); // klappt es nicht, dann beim nächsten Start
  if (settings === undefined) return null;
  if (!settings?.profil) return <main className="mx-auto max-w-md px-4 pb-10"><Onboarding /></main>;

  const tief = ['neu', 'mahlzeit', 'trinken'].includes(seite);
  const screen =
    seite === 'neu' ? <NewMeal key={arg} tag={arg} />
    : seite === 'trinken' ? <Trinken key={arg} tag={arg} />
    : seite === 'mahlzeit' && arg ? <EditMeal key={arg} id={arg} />
    : seite === 'verlauf' ? <History />
    : seite === 'gewicht' ? <WeightScreen />
    : seite === 'profil' ? <ProfileScreen />
    : <Today tag={arg} />;
  return (
    <>
      <main className={`mx-auto max-w-md px-4 ${tief ? 'pb-36' : 'pb-28'}`}>{screen}</main>
      <Toasts tief={tief} />
      {!tief && (
        <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-20 border-t border-linie bg-karte pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto grid max-w-md grid-cols-4">
            {TABS.map(({ id, label, icon: I }) => {
              const on = id === seite || (id === 'heute' && !TABS.some((t) => t.id === seite));
              return (
                <li key={id}>
                  <a href={`#/${id}`} aria-current={on ? 'page' : undefined} className={`flex h-[68px] flex-col items-center justify-center gap-1 text-[13px] ${on ? 'font-bold text-kobalt' : 'text-leise'}`}>
                    <I size={23} strokeWidth={on ? 2.4 : 1.8} aria-hidden />{label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
