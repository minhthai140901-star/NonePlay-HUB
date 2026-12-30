// Loaded before the app: sends /api/* calls to the in-app server and fills two gaps of Android WebView.
const worker = new Worker('/np-server.js');
const waiting = new Map<number, (r: any) => void>();
let seq = 0;
worker.onmessage = (e) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); };

const realFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const raw = input instanceof Request ? input.url : String(input);
  const url = new URL(raw, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
  const signal = init?.signal;
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const id = ++seq;
    signal?.addEventListener('abort', () => { waiting.delete(id); reject(signal.reason); }, { once: true });
    waiting.set(id, (r) => resolve(new Response(r.body, { status: r.status, headers: r.headers })));
    worker.postMessage({ id, url: url.pathname + url.search });
  });
};

const native = (path: string) => realFetch(`/__np/${path}`, { headers: { 'X-NonePlay': '1' } });
if (navigator.clipboard) {
  navigator.clipboard.readText = async () => {
    const r = await native('clipboard');
    if (!r.ok) throw new DOMException('Clipboard unavailable', 'NotAllowedError');
    return r.text();
  };
}
if (!('share' in navigator)) {
  (navigator as any).share = async (d: ShareData) => {
    const r = await native(`share?${new URLSearchParams({ title: d.title || '', text: [d.text, d.url].filter(Boolean).join('\n') })}`);
    if (!r.ok) throw new DOMException('Share unavailable', 'NotAllowedError');
  };
}

// Google sign-in runs in Android (GoogleAccount.java); the page only receives a short-lived token.
const googleWaiting = new Map<number, { resolve: (t: string) => void; reject: (e: unknown) => void }>();
let googleSeq = 0;
(window as any).__npGoogleDone = (id: number, token: string | null, error: string | null) => {
  const w = googleWaiting.get(id);
  googleWaiting.delete(id);
  if (token) w?.resolve(token);
  else w?.reject({ code: error || 'noneplay/unknown' });
};
(window as any).__npShell = {
  googleToken: ({ ask, email }: { ask: boolean; email?: string | null }) =>
    new Promise<string>((resolve, reject) => {
      const id = ++googleSeq;
      googleWaiting.set(id, { resolve, reject });
      if (!ask) setTimeout(() => (window as any).__npGoogleDone(id, null, 'noneplay/timeout'), 10_000);
      native(`google?${new URLSearchParams({ id: String(id), ask: ask ? '1' : '0', email: email || '' })}`).catch(reject);
    }),
};

// Player state goes to Android in order; a late older report must not overwrite a newer one.
let report = 0;
window.addEventListener('noneplay:player', (e) => {
  const d = (e as CustomEvent).detail;
  void native(`player?${new URLSearchParams({ n: String(++report), state: d.state, title: d.title || '' })}`).catch(() => {});
});

// Called by MainActivity.java
(window as any).__npOpen = (text: string) => {
  const m = /(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\/\S+/i.exec(text);
  (window as any).__npPendingLink = m ? m[0] : text;
  window.dispatchEvent(new Event('noneplay:link'));
};
(window as any).__npPip = (on: boolean) => document.documentElement.classList.toggle('np-pip', on);
const shared = new URLSearchParams(location.search).get('open');
if (shared) {
  history.replaceState(null, '', '/');
  (window as any).__npOpen(shared);
}

// Floating window: only the video, edge to edge, whatever page is open.
const css = document.createElement('style');
css.textContent = `
html.np-pip, html.np-pip body { background:#000!important; overflow:hidden!important }
html.np-pip body { visibility:hidden!important }
html.np-pip body *:has([data-np-stage]) { transform:none!important; filter:none!important; backdrop-filter:none!important;
  -webkit-backdrop-filter:none!important; perspective:none!important; contain:none!important; will-change:auto!important;
  overflow:visible!important; clip-path:none!important; opacity:1!important; transition:none!important; animation:none!important }
html.np-pip [data-np-stage] { position:fixed!important; inset:0!important; width:100vw!important; height:100vh!important;
  aspect-ratio:auto!important; z-index:2147483647!important; visibility:visible!important }
html.np-pip [data-np-stage] * { visibility:visible!important }
html.np-pip [data-np-stage] button { display:none!important }`;
document.documentElement.appendChild(css);
