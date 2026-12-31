import type { School } from '../model.js';

export interface ImportNote {
  /** "changed" was brought over in a slightly different form, "skipped" was left out. */
  level: 'changed' | 'skipped';
  what: string;
  count: number;
}

export interface ImportResult {
  school: School;
  notes: ImportNote[];
}

export class Notes {
  private readonly map = new Map<string, ImportNote>();
  add(level: ImportNote['level'], what: string): void {
    const n = this.map.get(level + what);
    if (n) n.count++;
    else this.map.set(level + what, { level, what, count: 1 });
  }
  list(): ImportNote[] {
    return [...this.map.values()].sort((a, b) => b.count - a.count);
  }
}

/** Turns names into short, unique, readable ids. */
export class Ids {
  private readonly used = new Set<string>();
  private readonly known = new Map<string, string>();
  constructor(private readonly prefix: string) {}
  get(name: string): string {
    const old = this.known.get(name);
    if (old) return old;
    const slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    const base = `${this.prefix}-${slug || 'x'}`;
    let id = base;
    for (let i = 2; this.used.has(id); i++) id = `${base}-${i}`;
    this.used.add(id);
    this.known.set(name, id);
    return id;
  }
  has(name: string): boolean {
    return this.known.has(name);
  }
}
