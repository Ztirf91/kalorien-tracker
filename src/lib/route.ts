import { useSyncExternalStore } from 'react';

/** Kleine Hash-Navigation: die Zurück-Taste des Handys funktioniert, der Server braucht keine Umleitungen. */
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const useRoute = () => {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [seite = 'heute', arg] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { seite, arg: arg && decodeURIComponent(arg) };
};
export const go = (path: string, replace = false) => {
  if (replace) { history.replaceState(null, '', `#/${path}`); dispatchEvent(new HashChangeEvent('hashchange')); }
  else location.hash = `#/${path}`;
};

/** Foto auf dem Weg von der Kamera-Taste in den Erfassungsschritt */
let pending: File | undefined;
export const handOver = (f: File) => { pending = f; };
export const takeOver = () => pending;
export const clearHandOver = () => { pending = undefined; };
