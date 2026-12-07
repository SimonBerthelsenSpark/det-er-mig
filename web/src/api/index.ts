import { createHttpApi } from './http';
import { createMockApi } from './mock';
import type { Api } from './types';

/**
 * VITE_API_MODE=mock  → klikbar demo uden backend (simuleret MitID og SMS)
 * VITE_API_MODE=http  → rigtig backend
 *
 * Bemærk: frontend-valget er kun bekvemmelighed. Den reelle spærre mod
 * simuleret MitID i production ligger i backend (functions/src/config.ts).
 */
export const API_MODE = (import.meta.env.VITE_API_MODE as string | undefined) === 'http' ? 'http' : 'mock';

export const api: Api = API_MODE === 'http' ? createHttpApi() : createMockApi();
export * from './types';
