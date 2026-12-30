// Same requests to the original server.ts and to the in-app copy: answers must be identical.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { answer } = require('./fixture.cjs');
const { chromium } = require(process.env.PW || 'playwright');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };

const site = createServer(async (q, s) => {   // plays the part of LocalSite.java
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__np/upstream') {
    if (q.headers['x-noneplay'] !== '1') { s.writeHead(403).end(); return; }
    const [t, b] = answer(u.searchParams.get('url')); s.writeHead(200, { 'content-type': t + '; charset=utf-8' }).end(b); return;
  }
  if (u.pathname.startsWith('/api/youtube/avatar-proxy')) { s.writeHead(200, { 'content-type': 'image/png' }).end(await readFile('web-dist/assets/www/pwa-192x192.png')); return; }
  try { const f = u.pathname === '/' ? '/index.html' : u.pathname; s.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }).end(await readFile('web-dist/assets/www' + f)); } catch { s.writeHead(404).end(); }
}).listen(4100);
const orig = spawn('node', ['test/original.mjs'], { env: { ...process.env, PORT: '4101', NODE_ENV: 'production' }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:4100/');
await page.waitForTimeout(3500);
const id = 'aqz-KE-bpKQ', C = 'UC' + 'a'.repeat(22);
const urls = [`resolve?input=${id}`, `resolve?url=https://youtu.be/${id}`, 'resolve?input=bad', `resolve?input=${'x'.repeat(301)}`, `channel-avatar?videoId=${id}`, 'channel-avatar?handle=@abc', 'shorts?topic=music', 'shorts?topic=BAD!', 'search?q=nh%E1%BA%A1c', 'search?q=', `search?q=https://youtu.be/${id}`, 'suggest?q=nh', 'suggest?q=', `channel?handle=@kenhA&channelId=${C}&name=A`, 'channel', 'nope'];
let bad = 0;
for (const p of urls) {
  const a = await fetch(`http://localhost:4101/api/youtube/${p}`); const at = await a.text();
  const b = await page.evaluate(async (x) => { const r = await fetch(`/api/youtube/${x}`); return [r.status, await r.text()]; }, p);
  const ok = p === 'nope' ? b[0] === 404 : a.status === b[0] && at === b[1];
  if (!ok) { bad++; console.log('KHAC', p, a.status, b[0], at.slice(0, 200), '|', b[1].slice(0, 200)); } else console.log('giong', b[0], p.slice(0, 40));
}
await page.screenshot({ path: '/home/claude/w1.png' });
console.log('page errors:', errors, 'different:', bad);
await browser.close(); orig.kill(); site.close(); process.exit(bad || errors.length ? 1 : 0);
