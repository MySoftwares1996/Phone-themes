// dialp.cjs <now|new> [cases] : pages of the Phone app, pictures in outdial/<now|new>/<case>-<light|dark>.png. MODE=light,dark SCALE=1|2 SIZE=359x789
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [js = 'now', only] = process.argv.slice(2); const [W, Hh] = (process.env.SIZE || '359x789').split('x').map(Number);
const tap = (l, o = {}) => (p) => p.locator(`[aria-label="${l}"]`).first().click({ timeout: 4000, ...o });
const tapLike = (l) => (p) => p.locator(`[aria-label*="${l}"]`).first().click({ timeout: 4000 });
const word = (t, n = 0) => (p) => p.getByText(t, { exact: true }).nth(n).click({ timeout: 4000 });
const wait = (ms) => (p) => p.waitForTimeout(ms);
const hold = (sel, ms = 700) => async (p) => { const b = await p.locator(sel).first().boundingBox(); await p.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };
const drag = (sel, dx, dy, keep) => async (p) => { const b = await p.locator(sel).first().boundingBox(); const x = b.x + b.width * 0.45, y = b.y + b.height / 2; await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12); if (!keep) await p.mouse.up(); };
const scroll = (dy, x = 180, y = 500) => async (p) => { await p.mouse.move(x, y); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, dy / 6); await p.waitForTimeout(30); } };
const keys = (s) => async (p) => { for (const k of s) await p.locator(`[role=button][aria-label="${k}"], [role=button][aria-label^="${k},"]`).first().click({ timeout: 3000 }); };
const fs2 = require(path.join(__dirname, `dialcases-${js}.cjs`));
const CASES = fs2({ tap, tapLike, word, wait, hold, drag, scroll, keys });
(async () => {
  const root = path.join(__dirname, 'outdial'); fs.mkdirSync(path.join(root, js), { recursive: true });
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
  const srv = http.createServer((a, r) => { const f = path.join(root, decodeURI(a.url.split(/[?#]/)[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  await new Promise((r) => srv.on('listening', r)); const b = await chromium.launch(); const port = srv.address().port;
  const modes = (process.env.MODE || 'light,dark').split(','); const names = only && only !== 'all' ? only.split(',') : Object.keys(CASES); const jobs = names.flatMap((n) => modes.map((m) => [n, m]));
  const one = async ([n, m]) => {
    const c = CASES[n]; if (!c) return console.log('no case', n); const ctx = await b.newContext({ viewport: c.size ? { width: c.size[0], height: c.size[1] } : { width: W, height: Hh }, deviceScaleFactor: Number(process.env.SCALE || 1), timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
    const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(n, m, 'ERROR', String(e).slice(0, 300))); p.on('console', (e) => { const t = e.text(); if (e.type() === 'error' && !/404|ERR_/.test(t)) console.log(n, m, 'says', t.slice(0, 260)); });
    await p.clock.install({ time: new Date('2027-01-02T18:42:00+05:30') });
    await p.goto(`http://127.0.0.1:${port}/app.html?js=${js}#` + encodeURIComponent(JSON.stringify({ ...c.q, dark: m === 'dark' }))); await p.waitForTimeout(c.first ?? 1100);
    for (const step of c.do ?? []) { try { await step(p); } catch (e) { console.log(n, m, 'step failed:', String(e).split('\n')[0].slice(0, 200)); } await p.waitForTimeout(c.after ?? 650); }
    await p.waitForTimeout(c.last ?? 250); await p.screenshot({ path: path.join(root, js, `${n}-${m}.png`) }); await ctx.close();
  };
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(one));
  await b.close(); srv.close(); console.log('drawn', jobs.length);
})();
