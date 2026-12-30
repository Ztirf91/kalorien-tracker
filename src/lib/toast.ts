import { useSyncExternalStore } from 'react';
export interface Toast { text: string; aktion?: { label: string; run: () => unknown } }
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout>;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const hideToast = () => { current = null; emit(); };
export const toast = (t: Toast) => { current = t; clearTimeout(timer); timer = setTimeout(hideToast, t.aktion ? 7000 : 3500); emit(); };
export const useToast = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
