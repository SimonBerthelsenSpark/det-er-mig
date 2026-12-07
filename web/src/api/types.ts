import type { RequestMode, RequestStatus, ShareChoice } from '@shared/domain';

export type MitIDPurpose = 'login' | 'sender_verify' | 'recipient_verify';

export interface Session {
  userId: string;
  displayName: string | null; // null = onboarding ikke gennemført
  phone: string | null; // verificeret telefonnummer (E.164) – aldrig et identitetsbevis
  authenticatedAt: string;
  onboarded: boolean;
}

export interface VerifiedParty {
  verifiedAt: string;
  share: ShareChoice;
  /** Kun sat hvis parten aktivt har valgt at dele et navn fra MitID. */
  verifiedName: string | null;
}

export interface Receipt {
  receiptId: string;
  requestId: string;
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  payload: string; // kanonisk JSON, der er signeret
  signature: string; // base64url
  keyId: string;
}

export interface IdentityRequestView {
  id: string;
  shortId: string; // menneskeligt anmodnings-ID, fx DEM-7K3P-Q9
  status: RequestStatus;
  mode: RequestMode;
  recipientPhoneMasked: string;
  recipientLabel: string | null; // afsenderens eget kaldenavn for modtageren
  message: string;
  sharedReference: string | null;
  createdAt: string;
  expiresAt: string;
  resendCount: number;
  smsStatus: 'queued' | 'sent' | 'delivered' | 'failed' | null;
  sender: VerifiedParty | null; // afsenderens bekræftelse (gensidig)
  recipient: VerifiedParty | null;
  reply: string | null;
  receipt: Receipt | null;
  unread: boolean;
}

export interface CreateRequestInput {
  phone: string;
  recipientLabel?: string;
  message: string;
  mode: RequestMode;
  sharedReference?: string;
  /** Ved gensidig: hvad afsenderen selv vil dele med modtageren. */
  senderShare?: ShareChoice;
}

/** Hvad modtageren ser EFTER kode + telefonnummer er kontrolleret. */
export interface RecipientView {
  token: string;
  senderDisplayName: string;
  senderAuthenticated: boolean;
  senderVerifiedName: string | null;
  message: string;
  sharedReference: string | null;
  createdAt: string;
  mode: RequestMode;
  status: RequestStatus;
  reply: string | null;
}

export interface SmsLogEntry {
  id: string;
  to: string;
  body: string;
  at: string;
  status: 'delivered' | 'failed';
}

export interface AdminStats {
  users: number;
  requests: number;
  verified: number;
  declined: number;
  completionRate: number;
  avgVerifySeconds: number | null;
  smsSent: number;
  mitidAuths: number;
  costPerVerificationDkk: number | null;
  revenueDkk: number;
  abuseReports: number;
  technicalErrors: number;
  securityEvents: number;
}

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface Api {
  readonly mode: 'mock' | 'http';

  getSession(): Promise<Session | null>;
  logout(): Promise<void>;

  /** Starter MitID via brokeren. Returnerer den URL browseren skal sendes til. */
  beginMitID(purpose: MitIDPurpose, opts: { returnTo: string; requestId?: string; recipientToken?: string }): Promise<string>;
  /** Kaldes på retur-siden med hele query-strengen fra brokeren. Backend validerer alt. */
  finishMitID(query: string): Promise<{ purpose: MitIDPurpose; returnTo: string }>;

  completeOnboarding(input: { displayName: string; acceptedTerms: boolean; acceptedPrivacy: boolean }): Promise<Session>;
  startPhoneVerification(phone: string): Promise<void>;
  confirmPhoneVerification(code: string): Promise<Session>;
  updateDisplayName(name: string): Promise<Session>;

  createDraft(input: CreateRequestInput): Promise<IdentityRequestView>;
  sendRequest(id: string): Promise<IdentityRequestView>;
  listRequests(): Promise<IdentityRequestView[]>;
  getRequest(id: string): Promise<IdentityRequestView>;
  markRead(id: string): Promise<void>;
  cancelRequest(id: string): Promise<IdentityRequestView>;
  resendRequest(id: string): Promise<IdentityRequestView>;
  reportRequest(id: string, reason: string): Promise<void>;
  deleteRequest(id: string): Promise<void>;
  verifyReceipt(receipt: Receipt): Promise<boolean>;

  // Modtager – kræver ingen konto
  lookupCode(code: string): Promise<{ lookupToken: string }>;
  openRequest(lookupToken: string, phone: string): Promise<RecipientView>;
  getRecipientView(token: string): Promise<RecipientView>;
  prepareRecipientVerification(token: string, input: { reply: string; share: ShareChoice }): Promise<void>;
  recipientDecline(token: string): Promise<void>;
  recipientReport(token: string, reason: string, block: boolean): Promise<void>;

  exportMyData(): Promise<string>;
  deleteAccount(): Promise<void>;

  adminStats(): Promise<AdminStats>;

  /** Kun mock: viser de SMS'er, der ville være sendt. */
  demoSmsLog?(): Promise<SmsLogEntry[]>;
  demoReset?(): Promise<void>;
}
