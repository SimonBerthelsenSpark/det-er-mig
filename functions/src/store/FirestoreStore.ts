/**
 * Firestore-implementering. Kun backend (Admin SDK) har adgang – firestore.rules nægter al klientadgang.
 * Kræver TTL-politikker på felterne `expiresAt`/`deleteAt` (se docs/DEPLOYMENT.md).
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { Doc, Store } from './Store.js';

/** Firestore TTL kræver Timestamp-felter: spejl ISO-datoer til *Ts-felter, som TTL-politikkerne peger på. */
const TTL_FIELDS = ['expiresAt', 'deleteAt', 'absoluteExpiresAt'];
function withTtl<T extends Doc>(doc: T): T {
  const out: Doc = { ...doc };
  for (const f of TTL_FIELDS) if (typeof doc[f] === 'string') out[`${f}Ts`] = Timestamp.fromDate(new Date(doc[f] as string));
  return out as T;
}
function stripTtl<T extends Doc>(doc: Doc | undefined): T {
  const out: Doc = { ...doc };
  for (const f of TTL_FIELDS) delete out[`${f}Ts`];
  return out as T;
}

export class FirestoreStore implements Store {
  private db: Firestore;
  constructor(databaseId: string) {
    const app = getApps()[0] ?? initializeApp();
    this.db = getFirestore(app, databaseId);
  }
  async get<T extends Doc>(c: string, id: string) {
    const s = await this.db.collection(c).doc(id).get();
    return s.exists ? stripTtl<T>(s.data()) : null;
  }
  async put<T extends Doc>(c: string, id: string, doc: T) {
    await this.db.collection(c).doc(id).set(withTtl(doc));
  }
  async del(c: string, id: string) {
    await this.db.collection(c).doc(id).delete();
  }
  async where<T extends Doc>(c: string, field: string, value: unknown, limit = 500) {
    const q = await this.db.collection(c).where(field, '==', value).limit(limit).get();
    return q.docs.map((d) => stripTtl<T>(d.data()));
  }
  async update<T extends Doc>(c: string, id: string, fn: (cur: T | null) => T | null) {
    const ref = this.db.collection(c).doc(id);
    return this.db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const next = fn(s.exists ? stripTtl<T>(s.data()) : null);
      if (next === null) tx.delete(ref);
      else tx.set(ref, withTtl(next));
      return next;
    });
  }
  async incr(key: string, windowSeconds: number) {
    const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
    const ref = this.db.collection('rateLimits').doc(`${key}:${bucket}`);
    await ref.set(
      { n: FieldValue.increment(1), expiresAt: Timestamp.fromMillis((bucket + 2) * windowSeconds * 1000) },
      { merge: true },
    );
    return ((await ref.get()).data()?.n as number) ?? 1;
  }
  async add(c: string, doc: Doc) {
    return (await this.db.collection(c).add(withTtl(doc))).id;
  }
  async count(c: string, field?: string, value?: unknown) {
    const base = this.db.collection(c);
    const q = field ? base.where(field, '==', value) : base;
    return (await q.count().get()).data().count;
  }
}
