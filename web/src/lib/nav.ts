/**
 * Navigation ud af appen (til brokeren) og tilbage.
 * VITE_ROUTER=hash bruges til den statiske demo, der hostes uden server-side routing.
 */
export const ROUTER: 'browser' | 'hash' = import.meta.env.VITE_ROUTER === 'hash' ? 'hash' : 'browser';

export function redirect(url: string) {
  if (ROUTER === 'hash' && url.startsWith('/')) window.location.hash = url;
  else window.location.assign(url);
}
