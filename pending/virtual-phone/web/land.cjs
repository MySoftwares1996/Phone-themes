const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
(async () => { const root = path.join(__dirname, 'outl'); const T = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURI(q.url.split(/[?#]/)[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  const port = await new Promise((r) => srv.on('listening', () => r(srv.address().port))); const b = await chromium.launch();
  const pick = process.argv[2] ? new RegExp(process.argv[2]) : /./;
  const L = [['controls', 791, 360, '0,20,38,0'], ['controls', 720, 336, '24,20,30,0'], ['notes', 791, 360, '0,20,38,0'], ['links', 791, 360, '0,20,38,0'], ['ccedit', 791, 360, '0,20,38,0'], ['volume', 791, 360, '0,20,38,0'], ['music', 791, 360, '0,20,38,0'], ['bright', 791, 360, '0,20,38,0'], ['torch', 791, 360, '0,20,38,0'], ['controls', 360, 791, '40,16,0,0'], ['notes', 360, 791, '40,16,0,0'], ['music', 360, 791, '40,16,0,0'], ['bright', 360, 791, '40,16,0,0'], ['torch', 360, 791, '40,16,0,0']].filter((l) => pick.test(l[0] + '-' + l[1]));
  for (const [what, width, height, i] of L) { const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 }); p.on('pageerror', (e) => console.log(what, String(e).slice(0, 300)));
    const base = ['music', 'bright', 'torch'].includes(what) ? 'controls' : what; await p.goto(`http://localhost:${port}/app.html?i=${i}#new-${base}`); await p.waitForTimeout(3200);
    if (what === 'music') { await p.evaluate(() => { const { press, spot } = window.__T; return press(spot('[aria-label="Music page"]')); }); await p.waitForTimeout(900); }
    if (what === 'bright') { await p.evaluate(() => { const { press, spot } = window.__T; return press(spot('[aria-label="Brightness"]'), 700); }); await p.waitForTimeout(900); }
    if (what === 'torch') { await p.evaluate(() => { const { press, spot } = window.__T; return press(spot('[aria-label^="Torch"]'), 700); }); await p.waitForTimeout(900); }
    await p.screenshot({ path: `land/${what}-${width}.png` }); console.log(what, width); await p.close(); }
  await b.close(); srv.close(); })();
