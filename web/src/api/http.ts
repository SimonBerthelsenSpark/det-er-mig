/**
 * HTTP-klient mod den rigtige backend (/functions).
 * Sessionen bæres af en HttpOnly, Secure, SameSite=Strict cookie sat af backend.
 * Muterende kald sender et CSRF-token (double submit) i headeren X-CSRF-Token.
 */
import { ApiError, type Api, type Session } from './types';

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';

function csrf(): string {
  const m = /(?:^|;\s*)dem_csrf=([^;]+)/.exec(document.cookie);
  return m ? decodeURIComponent(m[1]) : '';
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(method !== 'GET' ? { 'X-CSRF-Token': csrf() } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.code ?? 'http_error', data.message ?? 'Noget gik galt. Prøv igen.');
  return data as T;
}

export function createHttpApi(): Api {
  return {
    mode: 'http',
    getSession: () =>
      call<Session>('GET', '/session').catch((e: ApiError) => (e.code === 'unauthenticated' ? null : Promise.reject(e))),
    logout: () => call('POST', '/session/logout'),
    beginMitID: async (purpose, opts) => (await call<{ url: string }>('POST', '/mitid/begin', { purpose, ...opts })).url,
    finishMitID: (query) => call('POST', '/mitid/finish', { query }),
    completeOnboarding: (input) => call('POST', '/me/onboarding', input),
    startPhoneVerification: (phone) => call('POST', '/me/phone/start', { phone }),
    confirmPhoneVerification: (code) => call('POST', '/me/phone/confirm', { code }),
    updateDisplayName: (displayName) => call('PATCH', '/me', { displayName }),
    createDraft: (input) => call('POST', '/requests', input),
    sendRequest: (id) => call('POST', `/requests/${encodeURIComponent(id)}/send`),
    listRequests: () => call('GET', '/requests'),
    getRequest: (id) => call('GET', `/requests/${encodeURIComponent(id)}`),
    markRead: (id) => call('POST', `/requests/${encodeURIComponent(id)}/read`),
    cancelRequest: (id) => call('POST', `/requests/${encodeURIComponent(id)}/cancel`),
    resendRequest: (id) => call('POST', `/requests/${encodeURIComponent(id)}/resend`),
    reportRequest: (id, reason) => call('POST', `/requests/${encodeURIComponent(id)}/report`, { reason }),
    deleteRequest: (id) => call('DELETE', `/requests/${encodeURIComponent(id)}`),
    verifyReceipt: async (receipt) => (await call<{ valid: boolean }>('POST', '/receipts/verify', receipt)).valid,
    lookupCode: (code) => call('POST', '/respond/lookup', { code }),
    openRequest: (lookupToken, phone) => call('POST', '/respond/open', { lookupToken, phone }),
    getRecipientView: (token) => call('POST', '/respond/view', { token }),
    prepareRecipientVerification: (token, input) => call('POST', '/respond/prepare', { token, ...input }),
    recipientDecline: (token) => call('POST', '/respond/decline', { token }),
    recipientReport: (token, reason, block) => call('POST', '/respond/report', { token, reason, block }),
    exportMyData: async () => JSON.stringify(await call('GET', '/me/export'), null, 2),
    deleteAccount: () => call('DELETE', '/me'),
    adminStats: () => call('GET', '/admin/stats'),
  };
}
