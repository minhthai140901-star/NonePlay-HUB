// Drives the page the way MainActivity.java does, with a fake YouTube player: reports, controls, links, floating window.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { answer } = require('./fixture.cjs');
const { chromium } = require(process.env.PW || 'playwright');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };
const reports = [], asked = []; let page, google_answer = () => ['tok1', null];
const site = createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__np/upstream') { const [t, b] = answer(u.searchParams.get('url')); s.writeHead(200, { 'content-type': t + '; charset=utf-8' }).end(b); return; }
  if (u.pathname === '/__np/google') {
    s.end(); const id = u.searchParams.get('id'); asked.push(u.searchParams.get('ask') + '|' + u.searchParams.get('email'));
    const [t, e] = google_answer(); setTimeout(() => page.evaluate(([i, a, b]) => window.__npGoogleDone(Number(i), a, b), [id, t, e]), 50); return;
  }
  if (u.pathname === '/__np/player') { reports.push(u.searchParams.get('state') + '|' + u.searchParams.get('title')); s.end(); return; }
  try { const f = u.pathname === '/' ? '/index.html' : u.pathname; const d = await readFile('web-dist/assets/www' + f); s.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }).end(d); } catch { s.writeHead(404).end(); }
}).listen(4102);
const fakeYT = `window.YT={PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5},Player:function(el,o){
 const f=document.createElement('iframe');f.srcdoc='<body style="margin:0;background:linear-gradient(90deg,red,lime)">';el.replaceWith(f);let st=-1;
 const set=(x)=>{st=x;setTimeout(()=>o.events.onStateChange&&o.events.onStateChange({data:x,target:api}),20)};
 const api=new Proxy({playVideo(){set(1)},pauseVideo(){set(2)},getPlayerState:()=>st,isMuted:()=>false,getCurrentTime:()=>5,getDuration:()=>100,loadVideoById(){set(1)},getAvailableQualityLevels:()=>[],getIframe:()=>f},{get:(t,k)=>t[k]||(()=>undefined)});
 setTimeout(()=>o.events.onReady&&o.events.onReady({target:api}),50);return api;}};setTimeout(()=>window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady(),10);`;
const browser = await chromium.launch();
page = await browser.newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: fakeYT }));
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'DAT ' : 'HONG', n, ok ? '' : x); };
const last = () => reports.at(-1) || '';

await page.goto('http://localhost:4102/?open=' + encodeURIComponent('Xem nè https://youtu.be/aqz-KE-bpKQ?si=x'));
await page.waitForTimeout(3000);
check('link luc mo app -> dang phat', last().startsWith('playing|Tiêu đề'), reports);
check('dia chi sach, khong phat lai link', page.url() === 'http://localhost:4102/', page.url());
const ctl = (a) => page.evaluate((d) => window.dispatchEvent(new CustomEvent('noneplay:control', { detail: d })), a);
await ctl('pause'); await page.waitForTimeout(400); check('nut tam dung', last().startsWith('paused'), reports);
await ctl('play'); await page.waitForTimeout(400); check('nut phat', last().startsWith('playing'), reports);
for (const mode of ['mo rong', 'thu nho']) {
  if (mode === 'thu nho') { await page.evaluate(() => history.back()); await page.waitForTimeout(900); }
  await page.evaluate(() => window.__npPip(true));
  await page.setViewportSize({ width: 256, height: 144 }); await page.waitForTimeout(700);
  const r = await page.evaluate(() => { const b = document.querySelector('[data-np-stage]').getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); });
  check('cua so noi vua khung, ' + mode, r === '0,0,256,144', r);
  await page.screenshot({ path: `/home/claude/pip-${mode === 'mo rong' ? 1 : 2}.png` });
  await page.setViewportSize({ width: 390, height: 800 }); await page.evaluate(() => window.__npPip(false)); await page.waitForTimeout(500);
}
await page.screenshot({ path: '/home/claude/pip-3.png' });
await page.evaluate(() => window.__npOpen('https://www.youtube.com/watch?v=eRsGyueVLvQ')); await page.waitForTimeout(1500);
check('link moi khi app dang chay', last().startsWith('playing'), reports);
const google = () => page.getByRole('button', { name: /Google/ }).filter({ visible: true }).count();
await page.goto('http://localhost:4102/'); await page.waitForTimeout(2500);
check('trang chu khong co nut Google', (await google()) === 0, await google());
await page.screenshot({ path: '/home/claude/n1.png' });
await page.locator('nav button, div.fixed button').filter({ hasText: /^N$/ }).last().click(); await page.waitForTimeout(1200);
check('muc Ban co dung 1 nut Google', (await google()) === 1, await google());
await page.screenshot({ path: '/home/claude/n2.png' });
const yt = [];
await page.route('https://www.googleapis.com/**', (r) => {
  const u = r.request().url(); const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  yt.push(r.request().headers().authorization + ' ' + new URL(u).pathname);
  return r.fulfill({ headers: h, json: u.includes('userinfo') ? { sub: '42', name: 'Thái Thử', email: 'a@gmail.com', email_verified: true } : { items: [] } });
});
const signIn = () => page.getByRole('button', { name: 'Đăng nhập bằng Google' }).first().click();
google_answer = () => [null, 'noneplay/cancelled']; await signIn(); await page.waitForTimeout(600);
check('huy dang nhap -> bao ro', (await page.getByText('chưa hoàn tất đăng nhập').count()) > 0);
google_answer = () => [null, 'noneplay/not-registered']; await signIn(); await page.waitForTimeout(600);
check('Google chua nhan app -> bao ro', (await page.getByText('chưa nhận ra bản NonePlay').count()) > 0);
google_answer = () => ['tok1', null]; await signIn(); await page.waitForTimeout(1200);
check('dang nhap -> hien ten', (await page.getByText('Thái Thử').count()) > 0);
check('dang nhap -> doc YouTube luon', yt.some((x) => x.startsWith('Bearer tok1 /youtube')), yt);
check('lan dau cho chon tai khoan', asked.at(-1) === '1|', asked);
google_answer = () => ['tok2', null]; await page.reload(); await page.waitForTimeout(2500);
check('mo lai app -> tu dang nhap, khong hoi', asked.at(-1) === '0|a@gmail.com' && yt.some((x) => x.startsWith('Bearer tok2')), asked);
google_answer = () => [null, 'noneplay/needs-user']; await page.reload(); await page.waitForTimeout(2500);
check('het 7 ngay -> van giu ten, khong loi', (await page.getByRole('button', { name: /Tài khoản Google/ }).count()) === 1);
await page.screenshot({ path: '/home/claude/g1.png' });
await page.getByRole('button', { name: /Tài khoản Google/ }).click(); await page.getByText('Đăng xuất Google').click(); await page.waitForTimeout(500);
await page.reload(); await page.waitForTimeout(1500);
check('dang xuat -> khong con tai khoan', (await google()) === 0);
await page.evaluate(() => window.__npOpen('khong phai link')); await page.waitForTimeout(800);
check('khong loi trang', errors.length === 0, errors);
await browser.close(); site.close(); process.exit(bad ? 1 : 0);
