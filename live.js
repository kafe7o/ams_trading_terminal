// AMS терминал - записвач на живо. Пази последните 6 часа от книгата с ордери (снопове), сделките (footprint по 1m свещ)
// и ликвидациите от Binance, за да се виждат на графиката "Снопове на живо". Binance не дава история на книгата,
// затова сноповете се трупат от момента, в който е пуснат терминалът (и се пазят във файл при рестарт).
'use strict';
const fs = typeof require === 'function' ? require('fs') : null;   // in the browser (the website) there is no file: it records only while the page is open
const STEP = 10;                 // $ per price bucket
const KEEP = 6 * 3600e3;         // order book + candles history, minute by minute
const KEEP_HEAT = 24 * 3600e3;   // the order book older than that: folded into 5-minute columns and kept this long (for 1h / 4h / 1D views)
const COMPACT = 5 * 60e3;
const KEEP_LIQ = 24 * 3600e3;    // liquidations history
const MIN_QTY = 0.2;             // BTC: smaller averaged levels are dropped from the heatmap
const bk = p => Math.round(p / STEP) * STEP;
const minute = t => Math.floor(t / 60e3) * 60e3;

function createRecorder(opts = {}) {
  const now = opts.now || (() => Date.now()), file = opts.file;
  // Another contract than BTC (recorded in the browser): its own price bucket, its own sizes (K = how many of its units weigh as much as 1 BTC does in the bitcoin book) and its own whale size
  const STEP = opts.step || 10, K = opts.scale || 1, MIN_QTY = opts.minQty != null ? opts.minQty : 0.2, PD = opts.pdec != null ? opts.pdec : 1;
  const bk = STEP >= 1 ? p => Math.round(p / STEP) * STEP : p => +(Math.round(p / STEP) * STEP).toFixed(9);
  const heat = new Map();        // minute -> { n, b: Map(bucket -> summed qty), a: Map }
  const heat5 = new Map();       // 5 minutes -> { m: minutes folded in, b: Map(bucket -> sum of the minute averages), a: Map }, older than KEEP
  const candles = new Map();     // minute -> { t, o, h, l, c, v, fp: Map(bucket -> [buy, sell]) }
  let liq = [], book = { b: [], a: [], t: 0 }, status = { trades: 'чакам', depth: 'чакам', liq: 'чакам', since: now() };
  // order-flow events found by comparing each book snapshot with the trades in between
  let ev = [], prev = null, seg = new Map(), segLo = Infinity, segHi = -Infinity, last = 0, touches = [];
  const pulled = new Map();   // minute -> BTC pulled from the book without being traded
  const addEv = e => { if (ev.some(x => x.type === e.type && x.side === e.side && x.p === e.p && e.t - x.t < 60e3)) return; ev.push(e); };

  const sum = (rows) => { const m = new Map(); for (const [p, q] of rows) { const k = bk(+p); m.set(k, (m.get(k) || 0) + +q); } return m; };
  const r3 = m => [...m].map(([k, q]) => [k, +q.toFixed(3)]);
  function setBook(d) { book = { b: r3(sum(d.bids)), a: r3(sum(d.asks)), t: now() }; status.depth = 'на живо'; }   // "Книга сега" every second; the heat map and the events stay on their 5-second step
  function onDepth(d) {          // d: { bids: [[p, q]], asks: [[p, q]] } (strings or numbers)
    const t = minute(now()), col = heat.get(t) || { n: 0, b: new Map(), a: new Map() };
    const B = sum(d.bids), A = sum(d.asks);
    for (const [k, q] of B) col.b.set(k, (col.b.get(k) || 0) + q);
    for (const [k, q] of A) col.a.set(k, (col.a.get(k) || 0) + q);
    col.n++; heat.set(t, col);
    book = { b: r3(B), a: r3(A), t: now() }; status.depth = 'на живо';
    if (prev && last) {
      const all = [...prev.b.values(), ...prev.a.values()].sort((x, y) => x - y), med = all[Math.floor(all.length / 2)] || 1, big = Math.max(25 * K, med * 6), T = now();
      const hit = k => seg.has(k) || (segLo <= k + STEP / 2 && segHi >= k - STEP / 2);
      for (const [side, P, Nw] of [['bid', prev.b, B], ['ask', prev.a, A]]) {
        for (const [k, q] of P) {
          const nq = Nw.get(k) || 0, near = Math.abs(k - last) / last < 0.004;
          if (q >= big && nq < 0.3 * q && !hit(k) && near) {   // a big order vanished without trading: pulled (spoof?)
            addEv({ t: T, type: 'pull', side, p: k, q: +(q - nq).toFixed(1) }); const m = minute(T); pulled.set(m, (pulled.get(m) || 0) + q - nq);
          }
          if (q >= big && hit(k) && nq >= 0.5 * q && !touches.some(x => x.k === k)) touches.push({ k, side, q: nq, t: T });
          const f = seg.get(k), aggr = f ? (side === 'bid' ? f[1] : f[0]) : 0;   // market sells hit bids, market buys hit asks
          if (q >= big * 0.5 && aggr >= Math.max(8 * K, 0.2 * q) && nq >= 0.5 * q && (side === 'bid' ? segLo >= k - STEP : segHi <= k + STEP))
            addEv({ t: T, type: 'abs', side, p: k, q: +aggr.toFixed(1) });   // a lot was thrown at the level and it held: absorption
        }
      }
      touches = touches.filter(x => {   // touched a big level and price then moved $40+ away while the level stayed: rejection
        if (T - x.t > 120e3) return false;
        const held = ((x.side === 'bid' ? B : A).get(x.k) || 0) >= 0.4 * x.q, away = x.side === 'bid' ? last - x.k : x.k - last;
        if (held && away >= 4 * STEP) { addEv({ t: T, type: 'rej', side: x.side, p: x.k, q: +x.q.toFixed(1), away: STEP >= 1 ? Math.round(away) : +away.toFixed(PD) }); return false; }
        return true;
      });
    }
    prev = { b: B, a: A }; seg = new Map(); segLo = Infinity; segHi = -Infinity;
  }
  // big market orders ("whales"): one order that sweeps several prices arrives as several aggTrades with exactly the same time; they are joined into one.
  // Only the same millisecond: a millisecond apart is already another order (checked against Binance's trades on 05.12.2026; 2 ms glued strangers onto a whale)
  let whale = [], wcur = null; const WMIN = opts.wmin || 250e3;   // kept from 250 000 $ up (BTC)
  const wflush = () => { if (wcur && wcur.n >= WMIN) whale.push({ t: wcur.t, p: +(wcur.n / wcur.q).toFixed(PD), q: +wcur.q.toFixed(3), u: Math.round(wcur.n), side: wcur.side }); wcur = null; };
  function backfill(rows) {      // trades from before this start (read again from Binance after a restart), oldest first: only the whales are taken from them
    let g = null; const out = [], done = () => { if (g && g.n >= WMIN) out.push({ t: g.t, p: +(g.n / g.q).toFixed(PD), q: +g.q.toFixed(3), u: Math.round(g.n), side: g.side }); g = null; };
    for (const x of rows) { const T = +x.T, sd = x.m ? 'sell' : 'buy'; if (g && (g.side !== sd || T !== g.t)) done(); if (!g) g = { t: T, side: sd, q: 0, n: 0 }; g.q += +x.q; g.n += +x.p * +x.q; } done();
    const have = new Set(whale.map(x => x.t + x.side)); for (const w of out) if (!have.has(w.t + w.side)) whale.push(w);
  }
  let lastP = 0;                 // the last traded price, to check the liquidations against
  function onTrade(x) {          // x: { p, q, m (buyer is maker -> taker sold), T }
    const p = +x.p, q = +x.q, t = minute(+x.T || now()); if (p > 0) lastP = p;
    { const T = +x.T || now(), sd = x.m ? 'sell' : 'buy'; if (wcur && (wcur.side !== sd || T !== wcur.t)) wflush();
      if (!wcur) wcur = { t: T, side: sd, q: 0, n: 0 }; wcur.q += q; wcur.n += p * q; }
    let c = candles.get(t);
    if (!c) { c = { t, o: p, h: p, l: p, c: p, v: 0, fp: new Map() }; candles.set(t, c); }
    c.h = Math.max(c.h, p); c.l = Math.min(c.l, p); c.c = p; c.v += q;
    const k = bk(p), f = c.fp.get(k) || [0, 0]; f[x.m ? 1 : 0] += q; c.fp.set(k, f);
    const g = seg.get(k) || [0, 0]; g[x.m ? 1 : 0] += q; seg.set(k, g); segLo = Math.min(segLo, p); segHi = Math.max(segHi, p); last = p;
    status.trades = 'на живо';
  }
  function onLiq(o) {            // o: Binance forceOrder "o" object: S (SELL = a long was closed), ap/p, z/q, T
    const p = +(o.ap || o.p), q = +(o.z || o.q);
    if (!(p > 0 && q > 0)) return;
    if (lastP && Math.abs(p - lastP) / lastP > 0.01) return;   // a liquidation more than 1% away from the market is a bad message (one came 1 493 $ below the price), not a real fill
    liq.push({ t: +o.T || now(), p, q, side: o.S === 'SELL' ? 'long' : 'short' }); status.liq = 'на живо';
  }
  function seedKlines(rows) {    // Binance 1m klines -> candles without footprint (history before the terminal started)
    for (const x of rows) { const t = +x[0]; if (!candles.has(t)) candles.set(t, { t, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], fp: new Map() }); }
  }
  function prune() {
    const cut = now() - KEEP;
    for (const [t, c] of heat) if (t < cut) {   // a minute leaving the 6 hours is folded into its 5-minute column, not thrown away
      const t5 = Math.floor(t / COMPACT) * COMPACT, e = heat5.get(t5) || { m: 0, b: new Map(), a: new Map() }; e.m++;
      for (const side of ['b', 'a']) for (const [k, q] of c[side]) e[side].set(k, (e[side].get(k) || 0) + q / c.n);
      heat5.set(t5, e); heat.delete(t); }
    for (const t of heat5.keys()) if (t < now() - KEEP_HEAT) heat5.delete(t);
    for (const t of candles.keys()) if (t < cut) candles.delete(t);
    liq = liq.filter(x => x.t >= now() - KEEP_LIQ); ev = ev.filter(x => x.t >= now() - KEEP_LIQ); whale = whale.filter(x => x.t >= cut);
    for (const m of pulled.keys()) if (m < now() - 3600e3) pulled.delete(m);
  }
  const colOut = (t, c) => {     // averaged per minute; levels under MIN_QTY are left out
    const avg = m => [...m].map(([k, q]) => [k, +(q / c.n).toFixed(3)]).filter(x => x[1] >= MIN_QTY);
    return { t, b: avg(c.b), a: avg(c.a) };
  };
  const col5Out = (t, e) => { const avg = m => [...m].map(([k, q]) => [k, +(q / e.m).toFixed(3)]).filter(x => x[1] >= MIN_QTY); return { t, d: COMPACT, b: avg(e.b), a: avg(e.a) }; };
  const candleOut = c => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: +c.v.toFixed(3), fp: [...c.fp].map(([k, f]) => [k, +f[0].toFixed(3), +f[1].toFixed(3)]) });
  function snapshot(since = 0) { // everything that changed since `since` (the current minute is always included)
    prune();
    const s = minute(since) - 60e3;
    return {
      now: now(), step: STEP, status,
      heat: [...heat].filter(([t]) => t >= s).sort((x, y) => x[0] - y[0]).map(([t, c]) => colOut(t, c)),
      heat5: [...heat5].filter(([t]) => !since || t >= minute(since) - KEEP - 2 * COMPACT).sort((x, y) => x[0] - y[0]).map(([t, e]) => col5Out(t, e)),   // after the first read only the columns still filling
      candles: [...candles.values()].filter(c => c.t >= s).sort((x, y) => x.t - y.t).map(candleOut),
      liq: liq.filter(x => x.t >= since - 15e3), book,   // a little overlap: the page drops duplicates
      ev: ev.filter(x => x.t >= since - 15e3),
      pull: (() => { const m = minute(now()), n = Math.min(30, Math.floor((m - minute(status.since)) / 60e3)), v = [];   // minutes without pulls count as 0
        for (let i = 1; i <= n; i++) v.push(pulled.get(m - i * 60e3) || 0); v.sort((x, y) => x - y);
        return { now: +(pulled.get(m) || 0).toFixed(1), med: +(v.length ? v[Math.floor(v.length / 2)] : 0).toFixed(1), n }; })(),
    };
  }
  function whales(since = 0) {   // the Whales tab: 1m candles and the big orders since `since`
    prune(); const s = minute(since) - 60e3;
    return { now: now(), since: status.since, filled: status.filled || status.since, min: WMIN, nc: candles.size, nw: whale.length, candles: [...candles.values()].filter(c => c.t >= s).sort((x, y) => x.t - y.t).map(c => [c.t, c.o, c.h, c.l, c.c]), whale: whale.filter(x => x.t >= since - 5e3) };
  }
  function save() {
    if (!file || !fs) return;
    try { const s = snapshot(0); fs.writeFileSync(file, JSON.stringify({ saved: now(), heat: s.heat, heat5: s.heat5, candles: s.candles, liq: s.liq, ev: s.ev, whale })); } catch (e) { /* disk full or locked: keep running */ }
  }
  function load() {
    if (!file || !fs || !fs.existsSync(file)) return;
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (now() - d.saved > KEEP) return;
      for (const c of d.heat) heat.set(c.t, { n: 1, b: new Map(c.b), a: new Map(c.a) });
      for (const c of d.heat5 || []) heat5.set(c.t, { m: 1, b: new Map(c.b), a: new Map(c.a) });
      for (const c of d.candles) candles.set(c.t, { ...c, fp: new Map(c.fp.map(([k, b, s]) => [k, [b, s]])) });
      liq = d.liq || []; ev = d.ev || []; whale = d.whale || [];
    } catch (e) { /* broken file: start fresh */ }
  }
  function restore(d, w) {   // what the previous version of the server had recorded (handed over during a deploy), in the shape of snapshot(0) and whales(0)
    let n = 0;
    for (const c of d.heat || []) if (!heat.has(c.t)) heat.set(c.t, { n: 1, b: new Map(c.b), a: new Map(c.a) });
    for (const c of d.heat5 || []) if (!heat5.has(c.t)) heat5.set(c.t, { m: 1, b: new Map(c.b), a: new Map(c.a) });
    for (const c of d.candles || []) if (!candles.has(c.t)) { candles.set(c.t, { ...c, fp: new Map(c.fp.map(([k, b, s]) => [k, [b, s]])) }); n++; }
    liq = (d.liq || []).concat(liq); ev = (d.ev || []).concat(ev); if (w && Array.isArray(w.whale)) whale = w.whale.concat(whale);
    const st = d.status || {}; if (st.since > 0 && st.since < status.since) { status.filled = st.filled || st.since; status.since = st.since; }   // the record goes on, it does not start over
    prune(); return { candles: n, whales: whale.length };
  }
  return { onDepth, setBook, onTrade, onLiq, backfill, seedKlines, snapshot, whales, save, load, restore, prune, status };
}

// Live feed from Binance USDT-M futures: websocket for trades + liquidations, REST for the order book every 5 s.
function start(rec, log = console.log, opt = {}) {   // opt.light: the website on a phone, a smaller spot book less often
  const SYM = opt.sym || 'BTCUSDT';
  const timers = [], socks = new Set(); let dead = false;   // stop(): the browser recorder of another contract is closed when you pick a different one
  // Binance blocks an address that asks too much (418/429) and makes the block longer if the asking goes on: once told to stop, nothing more is asked until the time it gave has passed
  let banUntil = 0, banN = 0;
  const getJ = async u => { const fut = u.includes('fapi.binance.com'); if (fut && Date.now() < banUntil) throw new Error('пауза'); if (fut && banUntil && /спря заявките/.test(rec.status.rest || '')) rec.status.rest = 'паузата от Binance изтече';   // the old notice must not stay after its hour has passed
    const r = await fetch(u);
    if (fut && (r.status === 418 || r.status === 429)) { const ra = +(r.headers && r.headers.get && r.headers.get('retry-after')) || 0; banN++; banUntil = Date.now() + Math.max(ra * 1000 + 5000, Math.min(6 * 3600e3, 5 * 60e3 * 2 ** (banN - 1)));
      rec.status.rest = 'Binance спря заявките от този адрес до ' + new Date(banUntil).toISOString().slice(11, 16) + ' UTC'; throw new Error(r.status); }
    if (!r.ok) throw new Error(r.status); if (fut) { banN = 0; rec.status.rest = 'ok'; } return r.json(); };
  const seed = () => getJ(`https://fapi.binance.com/fapi/v1/klines?symbol=${SYM}&interval=1m&limit=360`).then(r => { rec.seedKlines(r); rec.status.seed = 'ok'; }).catch(e => { rec.status.seed = 'грешка ' + (e.message || e); if (!dead) setTimeout(seed, Math.max(30e3, banUntil - Date.now() + 5000)); });   // the cloud server may start before its network is up: try again
  if (rec.whales().nc >= 120) rec.status.seed = 'пренесени свещи, не питам Binance';   // the candles came from the previous version of the server: no need to knock on an address that Binance may be blocking
  else seed();
  if (opt.backfill) getJ(`https://fapi.binance.com/fapi/v1/aggTrades?symbol=${SYM}&limit=1000`).then(r => rec.backfill(r)).catch(() => {});   // one request: the big orders among the last 1000 trades, so the Whales tab does not start empty
  // (Reading the past trades again after a restart was tried and removed: it is hundreds of requests, and the cloud server's shared address got blocked by Binance, which stopped the order book too.)
  // Order book = Binance futures + spot, summed per $10. Each book is kept up to date from Binance's stream of changes, with one snapshot at the start
  // when Binance allows it. Nothing is asked every few seconds any more: the cloud server shares its address with others and got blocked for that.
  const mkBook = () => ({ b: new Map(), a: new Map(), n: 0 }), FUT = mkBook(), SPOT = mkBook();
  const put = (bk, d) => { let hiBid = 0, loAsk = Infinity;
    for (const [p, q] of d.b || d.bids || []) { const P = +p; if (+q > 0) { bk.b.set(P, +q); if (P > hiBid) hiBid = P; } else bk.b.delete(P); }
    for (const [p, q] of d.a || d.asks || []) { const P = +p; if (+q > 0) { bk.a.set(P, +q); if (P < loAsk) loAsk = P; } else bk.a.delete(P); }
    if (hiBid) for (const k of bk.a.keys()) if (k <= hiBid) bk.a.delete(k);   // a level left behind on the wrong side of the price is stale
    if (loAsk < Infinity) for (const k of bk.b.keys()) if (k >= loAsk) bk.b.delete(k); bk.n++; };
  const diffs = (url, bk, snapUrl) => { let w = null, lastAt = 0, wait = 1000;
    const go = () => { if (dead || typeof WebSocket === 'undefined') return; w = new WebSocket(url); socks.add(w);
      w.onopen = () => { wait = 1000; getJ(snapUrl).then(d => put(bk, d)).catch(() => {}); };   // without the snapshot the book fills in from the changes within minutes
      w.onmessage = ev => { lastAt = Date.now(); try { const m = JSON.parse(ev.data), d = m.data || m; if (d && d.e === 'depthUpdate') put(bk, d); } catch (e) {} };
      const me = w; w.onclose = () => { socks.delete(me); if (dead) return; setTimeout(go, wait); wait = Math.min(wait * 2, 30000); }; w.onerror = () => { try { me.close(); } catch (e) {} }; };
    go(); timers.push(setInterval(() => { if (lastAt && Date.now() - lastAt > 60e3) { lastAt = 0; try { w.close(); } catch (e) {} } }, 15e3)); };
  diffs(`wss://fstream.binance.com/stream?streams=${SYM.toLowerCase()}@depth@500ms`, FUT, `https://fapi.binance.com/fapi/v1/depth?symbol=${SYM}&limit=1000`);
  if (!opt.light) diffs(`wss://stream.binance.com:9443/stream?streams=${SYM.toLowerCase()}@depth@1000ms`, SPOT, `https://api.binance.com/api/v3/depth?symbol=${SYM}&limit=5000`);
  const depth = () => { const bb = Math.max(0, ...FUT.b.keys()), ba = Math.min(Infinity, ...FUT.a.keys()); if (!bb || ba === Infinity) { rec.status.depth = FUT.n ? 'книгата се пълни' : 'чакам книгата'; return; }
    // the whole book within ±2.5% of the price, and further out (to ±8%) the big walls only: a wall must not vanish from the chart just because the price ran away from it
    const mid = (bb + ba) / 2, lo = mid * 0.975, hi = mid * 1.025, flo = mid * 0.92, fhi = mid * 1.08, W = opt.wall || 20, bids = [], asks = [];
    for (const bk of [FUT, SPOT]) { for (const [p, q] of bk.b) { if (p >= lo || (p >= flo && q >= W)) bids.push([p, q]); else if (p < mid * 0.9) bk.b.delete(p); } for (const [p, q] of bk.a) { if (p <= hi || (p <= fhi && q >= W)) asks.push([p, q]); else if (p > mid * 1.1) bk.a.delete(p); } }
    if (++dn % 5 === 0) rec.onDepth({ bids, asks }); else rec.setBook({ bids, asks }); };
  let dn = 4; setTimeout(() => { if (!dead) depth(); }, 3000); timers.push(setInterval(depth, 1000));   // the book every second, the heat map and the events every 5
  let ws = null, lastMsg = 0, wait = 1000;
  const connect = () => {
    if (typeof WebSocket === 'undefined') { rec.status.trades = rec.status.liq = 'нужен е по-нов Node.js'; return; }
    if (dead) return; ws = new WebSocket(`wss://fstream.binance.com/market/stream?streams=${SYM.toLowerCase()}@aggTrade/${SYM.toLowerCase()}@forceOrder`); socks.add(ws); const me = ws;   // routed /market path (Binance change, 2026)
    ws.onopen = () => { wait = 1000; rec.status.trades = 'свързан, чакам сделки'; log('Снопове: връзка с Binance - OK'); };
    ws.onmessage = ev => {
      lastMsg = Date.now();
      try { const m = JSON.parse(ev.data), d = m.data; if (!d) return; if (d.e === 'aggTrade') rec.onTrade(d); else if (d.e === 'forceOrder') rec.onLiq(d.o); } catch (e) {}
    };
    ws.onclose = () => { socks.delete(me); if (dead) return; rec.status.trades = 'свързвам отново'; setTimeout(connect, wait); wait = Math.min(wait * 2, 30000); };
    ws.onerror = () => { try { me.close(); } catch (e) {} };
  };
  connect();
  timers.push(setInterval(() => { if (lastMsg && Date.now() - lastMsg > 60e3) { lastMsg = 0; try { ws.close(); } catch (e) {} } }, 15e3));   // silent socket: reconnect
  timers.push(setInterval(() => { rec.prune(); rec.save(); }, 60e3));
  return { stop() { dead = true; timers.forEach(clearInterval); for (const x of [...socks]) { try { x.close(); } catch (e) {} } } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createRecorder, start, STEP };
else window.AMSLive = { createRecorder, start, STEP };
