import { useEffect, useRef, useState } from 'react';
import type { Analysis } from '../../shared/schema';
import { analyze, AnalyzeError, checkCode } from '../lib/analyze';
import { patchSettings } from '../lib/db';
import { uid } from '../lib/format';
import type { Item } from '../lib/nutrition';
import { Field, Notice } from './ui';

export const toItems = (a: Analysis): Item[] => a.positionen.map(({ alkohol: _, getraenk, ...p }) => ({ ...p, ...(getraenk && { getraenk }), id: uid() }));

/** Bündelt Auswertung, Ladezustand, Abbruch und Fehler für neue und gemerkte Mahlzeiten. */
export function useAnalyzer(onResult: (a: Analysis) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AnalyzeError>();
  const ctl = useRef<AbortController>(undefined);
  useEffect(() => () => ctl.current?.abort(), []);
  const run = async (input: { bild?: Blob; text?: string }) => {
    ctl.current?.abort();
    const c = (ctl.current = new AbortController());
    setBusy(true);
    setError(undefined);
    try {
      const a = await analyze(input, c.signal);
      if (!c.signal.aborted) onResult(a);
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof AnalyzeError ? e : new AnalyzeError('app', 'Die Auswertung ist fehlgeschlagen. Versuch es noch einmal.'));
    } finally {
      if (ctl.current === c) setBusy(false);
    }
  };
  return { busy, error, run, cancel: () => { ctl.current?.abort(); setBusy(false); } };
}

export function CodeForm({ onSaved, label = 'Code speichern' }: { onSaved?: () => void; label?: string }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      if (!code.trim()) return setMsg('Gib den Zugangscode ein.');
      setBusy(true);
      setMsg('');
      try {
        await checkCode(code.trim());
        await patchSettings({ code: code.trim() });
        setCode('');
        onSaved?.();
      } catch (x) { setMsg((x as Error).message); } finally { setBusy(false); }
    }}>
      <Field label="Zugangscode" type="password" value={code} error={msg || undefined} onChange={(e) => { setCode(e.target.value); setMsg(''); }} hint="Der Code, den du auf Vercel als APP_ZUGANGSCODE festgelegt hast." />
      <button className="knopf haupt" disabled={busy}>{busy ? 'Wird geprüft' : label}</button>
    </form>
  );
}

export function AnalyzeProblem({ error, onRetry }: { error: AnalyzeError; onRetry: () => void }) {
  return (
    <div role="alert">
      <Notice><p>{error.message}</p></Notice>
      {error.code === 'zugangscode' && <div className="karte mt-3"><CodeForm onSaved={onRetry} label="Speichern und auswerten" /></div>}
    </div>
  );
}
