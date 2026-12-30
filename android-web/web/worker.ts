import '../../server';
import { handleLocalRequest } from './express-shim';

(globalThis as any).Buffer ??= { from: (x: unknown) => x };

// server.ts calls fetch(); the build maps that name here. Android performs the request (no CORS, desktop UA).
(globalThis as any).__npUpstream = (url: string, init: any = {}) => {
  const h = new Headers(init.headers);
  const params = new URLSearchParams({ url, ua: h.get('user-agent') || '', lang: h.get('accept-language') || '' });
  return fetch(`/__np/upstream?${params}`, { signal: init.signal, headers: { 'X-NonePlay': '1' } });
};

self.onmessage = async (e: MessageEvent) => {
  const { id, url } = e.data;
  const r = await handleLocalRequest(url);
  (self as any).postMessage({ id, ...r });
};
