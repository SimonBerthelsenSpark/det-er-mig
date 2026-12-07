import { randomUUID } from 'node:crypto';
import type { Doc, Store } from './Store.js';

export class MemoryStore implements Store {
  data = new Map<string, Map<string, Doc>>();
  private counters = new Map<string, { n: number; until: number }>();
  private col(c: string) {
    let m = this.data.get(c);
    if (!m) this.data.set(c, (m = new Map()));
    return m;
  }
  async get<T extends Doc>(c: string, id: string) {
    const d = this.col(c).get(id);
    return d ? (structuredClone(d) as T) : null;
  }
  async put<T extends Doc>(c: string, id: string, doc: T) {
    this.col(c).set(id, structuredClone(doc));
  }
  async del(c: string, id: string) {
    this.col(c).delete(id);
  }
  async where<T extends Doc>(c: string, field: string, value: unknown, limit = 500) {
    return [...this.col(c).values()].filter((d) => d[field] === value).slice(0, limit).map((d) => structuredClone(d) as T);
  }
  async update<T extends Doc>(c: string, id: string, fn: (cur: T | null) => T | null) {
    const next = fn(await this.get<T>(c, id));
    if (next === null) this.col(c).delete(id);
    else this.col(c).set(id, structuredClone(next));
    return next;
  }
  async incr(key: string, windowSeconds: number) {
    const now = Date.now();
    const cur = this.counters.get(key);
    const v = !cur || cur.until < now ? { n: 1, until: now + windowSeconds * 1000 } : { n: cur.n + 1, until: cur.until };
    this.counters.set(key, v);
    return v.n;
  }
  async add(c: string, doc: Doc) {
    const id = randomUUID();
    this.col(c).set(id, structuredClone(doc));
    return id;
  }
  async count(c: string, field?: string, value?: unknown) {
    const all = [...this.col(c).values()];
    return field ? all.filter((d) => d[field] === value).length : all.length;
  }
}
