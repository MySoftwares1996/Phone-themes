// words.cjs: how wide words are on the phone (Roboto), in dp.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
(async () => { const root = path.join(__dirname, 'outw'); const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<body></body>'); } r.end(fs.readFileSync(f)); }).listen(0);
  const port = await new Promise((r) => srv.on('listening', () => r(srv.address().port))); const b = await chromium.launch(); const p = await b.newPage(); await p.goto(`http://localhost:${port}/x`);
  const out = await p.evaluate(async (list) => { for (const w of [300, 400, 500, 600, 700]) { const f = new FontFace('R' + w, `url(r${w}.woff2)`); await f.load(); document.fonts.add(f); } const c = document.createElement('canvas').getContext('2d'); return list.map(([t, s, w]) => { c.font = `${s}px R${w}`; return `${String(Math.round(c.measureText(t).width * 10) / 10).padStart(6)}  ${s}/${w}  ${t}`; }); }, JSON.parse(fs.readFileSync(0, 'utf8')));
  console.log(out.join('\n')); await b.close(); srv.close(); })();
