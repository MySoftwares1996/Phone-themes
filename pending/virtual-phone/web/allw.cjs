// allw.cjs [pick] [units] [steps]: photographs the sheet of all widgets page by page (web/w/NN.png) and writes what is cut off (web/w/cut.txt).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const root = path.join(__dirname, 'outw'), out = path.join(__dirname, 'w');
  fs.mkdirSync(out, { recursive: true });
  const [pick = '', units = '', steps = ''] = process.argv.slice(2);
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
  const srv = http.createServer((q, r) => {
    const f = path.join(root, decodeURI(q.url.split(/[?#]/)[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0);
  const port = await new Promise((r) => srv.on('listening', () => r(srv.address().port)));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 740, height: 900 }, deviceScaleFactor: 1.5 });
  p.on('pageerror', (e) => console.log('PAGE ERROR', String(e.stack || e).slice(0, 700)));
  await p.goto(`http://localhost:${port}/allw.html?pick=${encodeURIComponent(pick)}&units=${units}&steps=${steps}`);
  await p.waitForFunction(() => document.querySelectorAll('[data-card]').length > 0, null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(1500);
  const cut = await p.evaluate(() => window.__look());
  fs.writeFileSync(path.join(out, 'cut.txt'), cut.join('\n') + '\n');
  const pages = await p.$$('[data-page]');
  console.log(pages.length, 'pages,', cut.length, 'places cut');
  for (const g of pages) {
    const n = await g.evaluate((e) => e.firstElementChild.textContent.split(' ')[0]);
    await g.screenshot({ path: path.join(out, String(n).padStart(2, '0') + '.png') });
  }
  await b.close();
  srv.close();
})();
