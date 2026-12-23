export const PROXY_URL = (import.meta.env.VITE_PROXY_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

export function isProxyConfigured(): boolean {
  return PROXY_URL.length > 0;
}
