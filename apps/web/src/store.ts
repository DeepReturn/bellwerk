import { parseSchool, type School } from 'bellwerk';
import { useSyncExternalStore } from 'react';

const KEY = 'bellwerk.school';
const LIMIT = 100;

interface Snapshot {
  school: School | undefined;
  canUndo: boolean;
  canRedo: boolean;
  storageFailed: boolean;
  /** What the browser had kept, when it can't be read any more. */
  unreadable?: string;
}

let past: (School | undefined)[] = [];
let future: (School | undefined)[] = [];
let snapshot: Snapshot = { ...load(), canUndo: false, canRedo: false, storageFailed: false };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function load(): { school: School | undefined; unreadable?: string } {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
    return { school: saved ? parseSchool(saved) : undefined };
  } catch {
    return { school: undefined, ...(saved ? { unreadable: saved } : {}) };
  }
}

function persist(): void {
  clearTimeout(timer);
  timer = undefined;
  let failed = false;
  try {
    if (snapshot.school) localStorage.setItem(KEY, JSON.stringify(snapshot.school));
    else localStorage.removeItem(KEY);
  } catch {
    failed = true;
  }
  if (failed !== snapshot.storageFailed) emit({ ...snapshot, storageFailed: failed });
}
window.addEventListener('pagehide', () => timer && persist());
// Another tab changed the school. Without this the two would overwrite each other.
window.addEventListener('storage', (e) => {
  const { school } = e.key === KEY ? load() : {};
  if (school) update(school);
});

function emit(next: Snapshot): void {
  snapshot = next;
  listeners.forEach((l) => l());
}

function show(school: School | undefined): void {
  emit({ ...snapshot, school, canUndo: past.length > 0, canRedo: future.length > 0 });
  clearTimeout(timer);
  timer = setTimeout(persist, 400);
}

let lastTag = '';
let lastTime = 0;

/**
 * Every change makes a new school object, which is all undo needs. Changes with
 * the same tag in quick succession, such as typing in one field, count as one.
 */
export function update(change: School | undefined | ((s: School) => School), tag = ''): void {
  const now = Date.now();
  const next = typeof change === 'function' ? (snapshot.school ? change(snapshot.school) : undefined) : change;
  if (next === snapshot.school) return;
  if (!tag || tag !== lastTag || now - lastTime > 1500) past = [...past.slice(-LIMIT), snapshot.school];
  lastTag = tag;
  lastTime = now;
  future = [];
  show(next);
}
export function undo(): void {
  if (!past.length) return;
  future = [snapshot.school, ...future];
  const previous = past[past.length - 1];
  past = past.slice(0, -1);
  lastTag = '';
  show(previous);
}
export function redo(): void {
  if (!future.length) return;
  past = [...past, snapshot.school];
  const next = future[0];
  future = future.slice(1);
  lastTag = '';
  show(next);
}

export const currentSchool = (): School | undefined => snapshot.school;
export const useStore = (): Snapshot =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );

export const newId = (prefix: string): string => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (school: School): string => school.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'school';

/** Opens a finished page in a new tab, ready to print. */
export function printPage(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
