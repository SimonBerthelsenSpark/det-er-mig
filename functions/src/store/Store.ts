/**
 * Minimalt lagringsinterface. Én "collection" pr. entitet i datamodellen (se docs/DATAMODEL.md).
 * FirestoreStore bruges i test/production; MemoryStore i unit-tests og lokal udvikling.
 */
export type Doc = Record<string, unknown>;

export interface Store {
  get<T extends Doc>(col: string, id: string): Promise<T | null>;
  put<T extends Doc>(col: string, id: string, doc: T): Promise<void>;
  del(col: string, id: string): Promise<void>;
  /** Enkel ligheds-forespørgsel på ét felt. */
  where<T extends Doc>(col: string, field: string, value: unknown, limit?: number): Promise<T[]>;
  /** Transaktionel læs-modificér-skriv. fn får null hvis dokumentet ikke findes. Returnér null for at slette. */
  update<T extends Doc>(col: string, id: string, fn: (cur: T | null) => T | null): Promise<T | null>;
  /** Tæller i et tidsvindue (rate limiting). Returnerer ny værdi. */
  incr(key: string, windowSeconds: number): Promise<number>;
  add(col: string, doc: Doc): Promise<string>;
  count(col: string, field?: string, value?: unknown): Promise<number>;
}

export const C = {
  users: 'users',
  identityRefs: 'identityReferences',
  sessions: 'sessions',
  requests: 'identityRequests',
  verificationEvents: 'verificationEvents',
  receipts: 'signedReceipts',
  smsDeliveries: 'smsDeliveries',
  consents: 'consentRecords',
  audit: 'auditEvents',
  abuse: 'abuseReports',
  blocks: 'blockedContacts',
  security: 'securityEvents',
  mitidTx: 'mitidTransactions',
  recipientTokens: 'recipientTokens',
  phoneChecks: 'phoneVerifications',
  providerCosts: 'providerCosts',
} as const;
