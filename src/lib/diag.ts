// Diagnostics: a small log of real errors so "something failed" can always be traced to its cause.
// Kept in memory and mirrored to a file so it survives a crash/restart. Nothing leaves the phone unless the user copies it.
import { File, Paths } from 'expo-file-system';

export interface DiagEntry { at: number; where: string; message: string; stack?: string }
const MAX = 60;
let entries: DiagEntry[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const file = () => new File(Paths.document, 'diagnostics.json');

export function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === 'string') return e;
  try { return JSON.stringify(e); } catch { return String(e); }
}

function persist() { try { const f = file(); if (!f.exists) f.create(); f.write(JSON.stringify(entries)); } catch { /* logging must never throw */ } }

export function loadDiag() {
  if (loaded) return; loaded = true;
  try { const f = file(); if (f.exists) { const arr = JSON.parse(f.textSync()); if (Array.isArray(arr)) entries = arr.slice(-MAX); } } catch { /* ignore */ }
}

/** Record an error (with where it happened) and return a short human message. */
export function logError(where: string, e: unknown): string {
  const message = errMsg(e);
  entries.push({ at: Date.now(), where, message, stack: e instanceof Error ? e.stack?.split('\n').slice(0, 6).join('\n') : undefined });
  if (entries.length > MAX) entries = entries.slice(-MAX);
  persist(); listeners.forEach((l) => l());
  return message;
}

export const getDiag = () => entries.slice().reverse();
export function clearDiag() { entries = []; persist(); listeners.forEach((l) => l()); }
export function subscribeDiag(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export const diagText = () => getDiag().map((e) => `[${new Date(e.at).toISOString()}] ${e.where}: ${e.message}${e.stack ? `\n${e.stack}` : ''}`).join('\n\n');

/** Catch anything nobody else caught (render crashes surface through the error boundary; this covers async ones). */
export function installGlobalHandler() {
  try {
    const EU = (globalThis as any).ErrorUtils;
    const prev = EU?.getGlobalHandler?.();
    EU?.setGlobalHandler?.((err: unknown, fatal?: boolean) => { logError(fatal ? 'fatal' : 'uncaught', err); prev?.(err, fatal); });
  } catch { /* ignore */ }
}
