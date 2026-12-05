// AMS терминал - локален сървър. Взима данните от Binance вместо браузъра (опциите на Binance не позволяват директно четене от страница).
// Пуска се с START_TERMINAL.bat или: node server.js   -> отваря http://localhost:8787
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = 8787, HOSTS = { fapi: 'fapi.binance.com', eapi: 'eapi.binance.com', drb: 'www.deribit.com' };   // drb: Deribit's public volatility index (DVOL)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// без вход: логото и всичко, което телефонът и лаптопът искат, за да инсталират сайта като приложение (няма нищо тайно в тях)
const OPEN = new Set(['/favicon.png', '/logo.png', '/icon-192.png', '/icon-512.png', '/icon-mask.png', '/apple-icon.png', '/manifest.webmanifest', '/sw.js']);
const auth = require('./auth.js');   // login for the cloud site; on your PC there is no login
const live = require('./live.js'), rec = live.createRecorder({ file: path.join(__dirname, 'live_cache.json') });
const xw = require('./xwhale.js').createX();
// здравето на процеса: от колко време върви, памет, процесор и забавяне, за да се вижда отвън дали сървърът се е рестартирал или е претоварен
const diag = { lag: 0, cpu: 0 }; { let c0 = process.cpuUsage(), t0 = Date.now(), e0 = Date.now();
  setInterval(() => { const n = Date.now(); diag.lag = Math.max(0, n - e0 - 1000); e0 = n; }, 1000).unref();
  setInterval(() => { const c = process.cpuUsage(c0), n = Date.now(); diag.cpu = Math.round((c.user + c.system) / 1000 / (n - t0) * 1000) / 10; c0 = process.cpuUsage(); t0 = n; }, 60e3).unref(); }   // китовете на BTC от Bybit, OKX, Coinbase, Bitget и Binance спот, денонощно
const cache = new Map();   // short cache so many panels do not hammer Binance
const paused = new Map();   // host -> until when Binance told this address to stop asking (418/429)
async function proxy(host, rest, res) {
  const url = `https://${HOSTS[host]}${rest}`, hit = cache.get(url);
  if (Date.now() < (paused.get(host) || 0)) { res.writeHead(503, { 'content-type': 'application/json' }); return res.end('{"error":"paused"}'); }
  if (hit && Date.now() - hit.t < 4000) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(hit.body); }
  try {
    const r = await fetch(url), body = await r.text();
    if (r.status === 418 || r.status === 429) paused.set(host, Date.now() + Math.max((+r.headers.get('retry-after') || 0) * 1000 + 5000, 5 * 60e3));
    if (r.ok) cache.set(url, { t: Date.now(), body });
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(body);
  } catch (e) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: String(e.message || e) })); }
}
const mcache = new Map();
async function macro(kind, id, res) {
  const url = kind === 'fred' ? `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`
    : "https://publicreporting.cftc.gov/resource/gpe5-46if.json?$limit=60&$order=report_date_as_yyyy_mm_dd%20DESC&$where=market_and_exchange_names=%27BITCOIN%20-%20CHICAGO%20MERCANTILE%20EXCHANGE%27";
  const hit = mcache.get(url), type = kind === 'fred' ? 'text/csv; charset=utf-8' : 'application/json';
  if (hit && Date.now() - hit.t < 3 * 3600e3) { res.writeHead(200, { 'content-type': type }); return res.end(hit.body); }
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'AMS-terminal/1.0' } }), body = await r.text();
    if (!r.ok) throw new Error(kind + ' ' + r.status);
    mcache.set(url, { t: Date.now(), body }); res.writeHead(200, { 'content-type': type }); res.end(body);
  } catch (e) { if (hit) { res.writeHead(200, { 'content-type': type }); return res.end(hit.body); } res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: String(e.message || e) })); }
}
// currencies of the world against the euro, daily, from the European Central Bank (free reference rates, last 90 days)
let fxc = { t: 0, body: '' };
async function fx(res) {
  if (!fxc.body || Date.now() - fxc.t > 3 * 3600e3) { try { const r = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml'); if (r.ok) { const x = await r.text(), days = [];
        for (const m of x.matchAll(/<Cube time=['"]([\d-]+)['"]>([\s\S]*?)<\/Cube>/g)) { const r2 = {}; for (const c of m[2].matchAll(/currency=['"]([A-Z]{3})['"] rate=['"]([\d.]+)['"]/g)) r2[c[1]] = +c[2]; days.push({ d: m[1], r: r2 }); }
        if (days.length) fxc = { t: Date.now(), body: JSON.stringify({ days }) }; } } catch (e) { /* keep the last good copy */ } }
  if (!fxc.body) { res.writeHead(502, { 'content-type': 'application/json' }); return res.end('{"error":"ECB"}'); }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(fxc.body);
}
const CLOUD = !!process.env.PORT;   // on Render (the cloud server for the website) PORT is given; on your PC it is not
const ORIGINS = /^https:\/\/kafe7o\.github\.io$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;   // who may read the data from the browser
// news: the week's economic calendar (ForexFactory) and crypto headlines (CoinDesk), kept a while so we do not hammer them
const ncache = { cal: null, calT: 0, rss: null, rssT: 0 };
const unx = t => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
// actual values after release: Myfxbook's calendar feed (only the current day), kept for 9 days in memory
const mfx = new Map(); let mfxT = 0;
const dec = t => t.replace(/&#60;/g, '<').replace(/&#62;/g, '>').replace(/&#39;/g, "'").replace(/&#34;/g, '"').replace(/&amp;/g, '&');
async function pullActuals(ua) {
  if (Date.now() - mfxT < 5 * 60e3) return; mfxT = Date.now();
  try {
    const r = await fetch('https://www.myfxbook.com/rss/forex-economic-calendar-events', ua); if (!r.ok) { ncache.actErr = 'Myfxbook ' + r.status; return; }
    for (const [, it] of (await r.text()).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const title = ((it.match(/<title>([^<]*)/) || [])[1] || '').trim(); if (!/^United States /.test(title)) continue;
      const t = Date.parse((it.match(/<pubDate>([^<]*)/) || [])[1] || ''), td = [...dec((it.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '').matchAll(/<td>([\s\S]*?)<\/td>/g)].map(m => m[1].replace(/<[^>]*>/g, '').trim());
      if (!isFinite(t) || td.length < 5) continue;
      const name = title.replace(/^United States /, ''); mfx.set(t + '|' + name, { t, title: name, previous: td[2], consensus: td[3], actual: td[4] });
    }
    for (const [k, v] of mfx) if (v.t < Date.now() - 9 * 864e5) mfx.delete(k);
    ncache.actErr = '';
  } catch (e) { ncache.actErr = String(e.message || e); }
}
async function news(res) {
  const ua = { headers: { 'user-agent': 'AMS-terminal/1.0' } }, now = Date.now();
  if (now - ncache.calT > (ncache.cal ? 30 : 5) * 60e3) { ncache.calT = now;   // failed last time: try again sooner
    try { const r = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', ua); ncache.calErr = r.ok ? '' : 'ForexFactory ' + r.status; if (r.ok) { const all = await r.json(); ncache.cal = all.filter(e => e.country === 'USD' && (e.impact === 'High' || e.impact === 'Medium')).map(e => ({ t: Date.parse(e.date), title: e.title, impact: e.impact, forecast: e.forecast || '', previous: e.previous || '' }));
      ncache.world = all.filter(e => e.impact === 'High' && e.country && e.country !== 'All').map(e => ({ t: Date.parse(e.date), title: e.title, cur: e.country, forecast: e.forecast || '', previous: e.previous || '' })); }   /* world: the strong releases of every currency, for the World tab */ } catch (e) { ncache.calErr = String(e.message || e); } }
  await pullActuals(ua);
  if (now - ncache.rssT > 10 * 60e3) { ncache.rssT = now;
    try { const r = await fetch('https://www.coindesk.com/arc/outboundfeeds/rss/', ua); if (r.ok) { const x = await r.text();
      ncache.rss = [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 15).map(([, it]) => ({ title: unx((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ''), link: unx((it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || ''), t: Date.parse(unx((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '')) })).filter(n => n.title); } } catch (e) {} }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ cal: ncache.cal || [], world: ncache.world || [], news: ncache.rss || [], calErr: ncache.calErr || '', act: [...mfx.values()].filter(v => v.actual), actErr: ncache.actErr || '' }));
}
const AUTH = CLOUD;   // the website never opens without signing in; with no accounts set in Render yet, nobody gets past the sign-in page
async function indexFor(user, res) {   // the page with the account's own data (positions, drawings, settings) put in before the scripts start
  let st = { rev: 0, k: {} }; try { st = await auth.loadState(user); } catch (e) { /* storage down: the browser's copy is used */ }
  const me = JSON.stringify({ user, name: auth.nameOf(user), persist: auth.persist, state: st }).replace(/</g, '\\u003c');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('<script src="cloud.js"></script>', `<script>window.AMS_ME=${me};window.AMS_VER=${JSON.stringify((process.env.RENDER_GIT_COMMIT || '').slice(0, 7))}</script>\n<script src="sync.js"></script>\n<script src="cloud.js"></script>`);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'SAMEORIGIN' }); res.end(html);
}
const server = http.createServer((req, res) => {
  const o = req.headers.origin, pathOnly = req.url.split('?')[0];
  if (req.url === '/ping') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('ok ' + (process.env.RENDER_GIT_COMMIT || '').slice(0, 7)); }   // which version is running, to check a deploy from outside
  if (OPEN.has(pathOnly)) { let img; try { img = fs.readFileSync(path.join(__dirname, pathOnly.slice(1))); } catch (e) { res.writeHead(404); return res.end(); }   /* a missing picture must never take the server down */
    res.writeHead(200, { 'content-type': TYPES[path.extname(pathOnly)], 'cache-control': pathOnly === '/sw.js' ? 'no-cache' : 'max-age=3600' }); return res.end(img); }   // the logo is not a secret: the sign-in page shows it in the browser tab too
  if (pathOnly === '/health') {   // how the recorder is doing, without signing in: nothing private, only counts and states
    const w = rec.whales(Date.now()); res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ ver: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7), now: w.now, since: w.since, filled: w.filled, candles: w.nc, whales: w.nw, status: rec.status, xwhales: xw.size, xstatus: xw.status, proc: { up: Math.round(process.uptime()), rssMB: Math.round(process.memoryUsage().rss / 1048576), cpu: diag.cpu, lagMs: diag.lag } }));
  }
  if (AUTH) {
    if (pathOnly === '/login') return auth.loginRoute(req, res);
    if (pathOnly === '/logout') return auth.logoutRoute(res);
    const user = auth.who(req);
    if (!user) {
      if (req.method === 'GET' && (pathOnly === '/' || pathOnly.endsWith('.html'))) { res.writeHead(302, { location: '/login', 'cache-control': 'no-store' }); return res.end(); }
      res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end('{"error":"login"}');
    }
    if (pathOnly === '/me') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ user })); }
    if (pathOnly === '/me/state') return auth.stateRoute(req, res, user);
    if (pathOnly === '/' || pathOnly === '/index.html') return indexFor(user, res);
  } else if (o && ORIGINS.test(o)) { res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); }
  if (req.url === '/news') return news(res);
  if (req.url === '/m/fx') return fx(res);
  if (/^\/live(\?|$)/.test(req.url)) {   // order book heatmap, 1m footprint candles and liquidations recorded by live.js
    const since = +(new URL(req.url, 'http://x').searchParams.get('since') || 0);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(rec.snapshot(since)));
  }
  if (/^\/whale(\?|$)/.test(req.url)) {   // the Whales tab: big market orders recorded by live.js, with the 1m candles under them
    const since = +(new URL(req.url, 'http://x').searchParams.get('since') || 0);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(rec.whales(since)));
  }
  if (/^\/xwhale(\?|$)/.test(req.url)) {   // the Whales tab: big orders of the other exchanges (xwhale.js)
    const since = +(new URL(req.url, 'http://x').searchParams.get('since') || 0);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(xw.whales(since)));
  }
  if (req.url === '/journal' && req.method === 'POST' && !CLOUD) {   // the trade journal (journal.js) is saved next to the terminal as journal.json
    let body = ''; req.on('data', c => { body += c; if (body.length > 4e6) req.destroy(); });
    req.on('end', () => { try { const j = JSON.parse(body); if (!Array.isArray(j)) throw new Error('not a list');
      fs.writeFileSync(path.join(__dirname, 'journal.json'), JSON.stringify(j, null, 1)); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); }
      catch (e) { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: String(e.message || e) })); } });
    return;
  }
  const mm = req.url.match(/^\/m\/(fred|cot)(?:\?id=([A-Z0-9]+))?$/);   // macro: FRED series (csv) and CFTC COT for CME bitcoin
  if (mm) return macro(mm[1], mm[2], res);
  const m = req.url.match(/^\/p\/(fapi|eapi)(\/.*)$/) || req.url.match(/^\/p\/(drb)(\/api\/v2\/public\/get_volatility_index_data\?.*)$/);
  if (m) return proxy(m[1], m[2], res);
  const f = path.join(__dirname, pathOnly === '/' ? 'index.html' : path.basename(pathOnly));
  if (!f.startsWith(__dirname) || f.includes(path.sep + 'tests' + path.sep) || !fs.existsSync(f) || /^(auth|server)\.js$|^\.|\.(bat|yaml|yml|md)$|^package\.json$/.test(path.basename(f))) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).on('error', () => { try { res.destroy(); } catch (e) {} }).pipe(res);
});
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.log('Терминалът вече върви в друг прозорец. Този може да го затвориш.'); process.exit(0); } throw e; });


// Finnhub (free key in FINNHUB_KEY): before anything is moved onto it, find out what the free plan really gives. The answer shows in /health, the key never leaves the server.
async function fhProbe() {
  const key = (process.env.FINNHUB_KEY || '').trim(), st = rec.status.fh = { key: key ? 'има (' + key.length + ' знака)' : 'няма' }; if (!key) return;
  const rest = async (name, path) => { try { const r = await fetch('https://finnhub.io/api/v1' + path + (path.includes('?') ? '&' : '?') + 'token=' + key), t = await r.text(); st[name] = r.status + ' ' + t.replace(/\s+/g, ' ').slice(0, 110); } catch (e) { st[name] = 'грешка ' + String(e.message || e).slice(0, 60); } };
  const now = Math.floor(Date.now() / 1000);
  await rest('quote', '/quote?symbol=AAPL'); await rest('quoteQQQ', '/quote?symbol=QQQ'); await rest('stockCandle', `/stock/candle?symbol=AAPL&resolution=60&from=${now - 5 * 86400}&to=${now}`);
  await rest('fxCandle', `/forex/candle?symbol=OANDA:EUR_USD&resolution=60&from=${now - 2 * 86400}&to=${now}`); await rest('fxRates', '/forex/rates?base=USD'); await rest('fxSymbols', '/forex/symbol?exchange=oanda');
  try { const ws = new WebSocket('wss://ws.finnhub.io?token=' + key), n = {}; st.ws = 'свързвам'; let first = '';
    ws.onopen = () => { st.ws = 'отворен'; for (const s of ['AAPL', 'NVDA', 'QQQ', 'SPY', 'TSLA', 'OANDA:EUR_USD']) ws.send(JSON.stringify({ type: 'subscribe', symbol: s })); };
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.type === 'trade') for (const d of m.data || []) n[d.s] = (n[d.s] || 0) + 1; else if (!first && m.type !== 'ping') first = String(ev.data).slice(0, 120); st.wsMsgs = n; if (first) st.wsOther = first; };
    ws.onerror = () => { st.ws = 'грешка'; }; ws.onclose = e => { st.ws += ' · затворен ' + (e.code || ''); };
    setTimeout(() => { st.ws += ' · слушах 120 s'; try { ws.close(); } catch (e) {} }, 120e3);
  } catch (e) { st.ws = 'грешка ' + String(e.message || e).slice(0, 60); }
}

if (require.main === module) (async () => {
  rec.load();
  // During a deploy Render starts this new version while the previous one is still answering at the public address.
  // Before taking over, ask it for everything it has recorded (order book heat, candles, whales, events), so a deploy does not wipe the record.
  const handoff = async () => {
    const me = process.env.RENDER_EXTERNAL_URL, cookie = auth.selfCookie && auth.selfCookie(); if (!me) return; if (!cookie) { rec.status.carry = 'няма акаунти, няма пренасяне'; return; }
    for (let k = 1; k <= 3; k++) { if (await handoff1(me, cookie, k)) return; await new Promise(r => setTimeout(r, 8000)); }   // старата версия може да е заета: още два опита
  };
  const handoff1 = async (me, cookie, k) => {
    try { const get = async p => { const r = await fetch(me + p, { headers: { cookie }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); if (r.status !== 200) throw new Error('отговор ' + r.status); return r.json(); };
      const [d, w] = await Promise.all([get('/live?since=0'), get('/whale?since=0')]), n = rec.restore(d, w);
      rec.status.carry = `пренесени от предишната версия: ${n.candles} свещи, ${n.whales} кита`; console.log(rec.status.carry);
      try { const x = await get('/xwhale?since=0'); rec.status.carry += `, ${xw.restore(x.whale)} от другите борси`; } catch (e) { /* the previous version did not have them yet */ }
      // the actual numbers of the news: Myfxbook shows only today's, so without this a deploy the day after a release lost them (NFP, unemployment...)
      try { const n = await get('/news'); for (const v of n.act || []) if (v && v.t && v.title && !mfx.has(v.t + '|' + v.title)) mfx.set(v.t + '|' + v.title, v); } catch (e) {}
      try { const h = await get('/health'); rec.status.carryLog = [`${new Date().toISOString().slice(11, 16)} от ${h.ver || '?'} (вървеше ${Math.round(((h.proc && h.proc.up) || 0) / 60)} мин): ${rec.status.carry}, опит ${k}`].concat((h.status && h.status.carryLog) || []).slice(0, 6); } catch (e) {}
      return true;
    } catch (e) { rec.status.carry = 'не се пренесоха (' + String(e.message || e).slice(0, 60) + `, опит ${k})`; console.log('Пренасяне: ' + rec.status.carry);
      rec.status.carryLog = [`${new Date().toISOString().slice(11, 16)}: ${rec.status.carry}`].concat(rec.status.carryLog || []).slice(0, 6); return false; }
  };
  if (CLOUD) {
    await handoff(); live.start(rec); xw.start();
    // fhProbe() е спряна: валутите са махнати, а пробата товареше сървъра 2 минути при всяко пускане
    server.listen(+process.env.PORT, '0.0.0.0', () => console.log('AMS терминал в облака на порт ' + process.env.PORT));
    const me = process.env.RENDER_EXTERNAL_URL;   // the free Render plan sleeps after 15 min without visits: knock on our own door every 10 min
    if (me) setInterval(() => fetch(me + '/ping').catch(() => {}), 10 * 60e3);
  } else { live.start(rec); xw.start(); server.listen(PORT, '127.0.0.1', () => console.log(`AMS терминал: http://localhost:${PORT}  (затвори прозореца, за да го спреш)`)); }
})();
module.exports = { server, proxy, cache, rec, xw };
