// AMS терминал - записвач на живо. Пази последните 6 часа от книгата с ордери (снопове), сделките (footprint по 1m свещ)
// и ликвидациите от Binance, за да се виждат на графиката "Снопове на живо". Binance не дава история на книгата,
// затова сноповете се трупат от момента, в който е пуснат терминалът (и се пазят във файл при рестарт).
'use strict';
const fs = typeof require === 'function' ? require('fs') : null;   // in the browser (the website) there is no file: it records only while the page is open
const STEP = 10;                 // $ per price bucket
const KEEP = 6 * 3600e3;         // order book + candles history
const KEEP_LIQ = 24 * 3600e3;    // liquidations history
const MIN_QTY = 0.2;             // BTC: smaller averaged levels are dropped from the heatmap
const bk = p => Math.round(p / STEP) * STEP;
const minute = t => Math.floor(t / 60e3) * 60e3;

function createRecorder(opts = {}) {
  const now = opts.now || (() => Date.now()), file = opts.file;
  const heat = new Map();        // minute -> { n, b: Map(bucket -> summed qty), a: Map }
  const candles = new Map();     // minute -> { t, o, h, l, c, v, fp: Map(bucket -> [buy, sell]) }
  let liq = [], book = { b: [], a: [], t: 0 }, status = { trades: 'чакам', depth: 'чакам', liq: 'чакам', since: now() };
  // order-flow events found by comparing each book snapshot with the trades in between
  let ev = [], prev = null, seg = new Map(), segLo = Infinity, segHi = -Infinity, last = 0, touches = [];
  const pulled = new Map();   // minute -> BTC pulled from the book without being traded
  const addEv = e => { if (ev.some(x => x.type === e.type && x.side === e.side && x.p === e.p && e.t - x.t < 60e3)) return; ev.push(e); };

  function onDepth(d) {          // d: { bids: [[p, q]], asks: [[p, q]] } (strings or numbers)
    const t = minute(now()), col = heat.get(t) || { n: 0, b: new Map(), a: new Map() };
    const sum = (rows) => { const m = new Map(); for (const [p, q] of rows) { const k = bk(+p); m.set(k, (m.get(k) || 0) + +q); } return m; };
    const B = sum(d.bids), A = sum(d.asks);
    for (const [k, q] of B) col.b.set(k, (col.b.get(k) || 0) + q);
    for (const [k, q] of A) col.a.set(k, (col.a.get(k) || 0) + q);
    col.n++; heat.set(t, col);
    const r3 = m => [...m].map(([k, q]) => [k, +q.toFixed(3)]);
    book = { b: r3(B), a: r3(A), t: now() }; status.depth = 'на живо';
    if (prev && last) {
      const all = [...prev.b.values(), ...prev.a.values()].sort((x, y) => x - y), med = all[Math.floor(all.length / 2)] || 1, big = Math.max(25, med * 6), T = now();
      const hit = k => seg.has(k) || (segLo <= k + STEP / 2 && segHi >= k - STEP / 2);
      for (const [side, P, Nw] of [['bid', prev.b, B], ['ask', prev.a, A]]) {
        for (const [k, q] of P) {
          const nq = Nw.get(k) || 0, near = Math.abs(k - last) / last < 0.004;
          if (q >= big && nq < 0.3 * q && !hit(k) && near) {   // a big order vanished without trading: pulled (spoof?)
            addEv({ t: T, type: 'pull', side, p: k, q: +(q - nq).toFixed(1) }); const m = minute(T); pulled.set(m, (pulled.get(m) || 0) + q - nq);
          }
          if (q >= big && hit(k) && nq >= 0.5 * q && !touches.some(x => x.k === k)) touches.push({ k, side, q: nq, t: T });
          const f = seg.get(k), aggr = f ? (side === 'bid' ? f[1] : f[0]) : 0;   // market sells hit bids, market buys hit asks
          if (q >= big * 0.5 && aggr >= Math.max(8, 0.2 * q) && nq >= 0.5 * q && (side === 'bid' ? segLo >= k - STEP : segHi <= k + STEP))
            addEv({ t: T, type: 'abs', side, p: k, q: +aggr.toFixed(1) });   // a lot was thrown at the level and it held: absorption
        }
      }
      touches = touches.filter(x => {   // touched a big level and price then moved $40+ away while the level stayed: rejection
        if (T - x.t > 120e3) return false;
        const held = ((x.side === 'bid' ? B : A).get(x.k) || 0) >= 0.4 * x.q, away = x.side === 'bid' ? last - x.k : x.k - last;
        if (held && away >= 40) { addEv({ t: T, type: 'rej', side: x.side, p: x.k, q: +x.q.toFixed(1), away: Math.round(away) }); return false; }
        return true;
      });
    }
    prev = { b: B, a: A }; seg = new Map(); segLo = Infinity; segHi = -Infinity;
  }
  // big market orders ("whales"): one order that sweeps several prices arrives as several aggTrades with the same time; they are joined into one
  let whale = [], wcur = null; const WMIN = 250e3;   // kept from 250 000 $ up
  const wflush = () => { if (wcur && wcur.n >= WMIN) whale.push({ t: wcur.t, p: +(wcur.n / wcur.q).toFixed(1), q: +wcur.q.toFixed(3), u: Math.round(wcur.n), side: wcur.side }); wcur = null; };
  function backfill(rows) {      // trades from before this start (read again from Binance after a restart), oldest first: only the whales are taken from them
    let g = null; const out = [], done = () => { if (g && g.n >= WMIN) out.push({ t: g.t, p: +(g.n / g.q).toFixed(1), q: +g.q.toFixed(3), u: Math.round(g.n), side: g.side }); g = null; };
    for (const x of rows) { const T = +x.T, sd = x.m ? 'sell' : 'buy'; if (g && (g.side !== sd || Math.abs(T - g.t) > 2)) done(); if (!g) g = { t: T, side: sd, q: 0, n: 0 }; g.q += +x.q; g.n += +x.p * +x.q; } done();
    const have = new Set(whale.map(x => x.t + x.side)); for (const w of out) if (!have.has(w.t + w.side)) whale.push(w);
  }
  function onTrade(x) {          // x: { p, q, m (buyer is maker -> taker sold), T }
    const p = +x.p, q = +x.q, t = minute(+x.T || now());
    { const T = +x.T || now(), sd = x.m ? 'sell' : 'buy'; if (wcur && (wcur.side !== sd || Math.abs(T - wcur.t) > 2)) wflush();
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
    liq.push({ t: +o.T || now(), p, q, side: o.S === 'SELL' ? 'long' : 'short' }); status.liq = 'на живо';
  }
  function seedKlines(rows) {    // Binance 1m klines -> candles without footprint (history before the terminal started)
    for (const x of rows) { const t = +x[0]; if (!candles.has(t)) candles.set(t, { t, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], fp: new Map() }); }
  }
  function prune() {
    const cut = now() - KEEP;
    for (const t of heat.keys()) if (t < cut) heat.delete(t);
    for (const t of candles.keys()) if (t < cut) candles.delete(t);
    liq = liq.filter(x => x.t >= now() - KEEP_LIQ); ev = ev.filter(x => x.t >= now() - KEEP_LIQ); whale = whale.filter(x => x.t >= cut);
    for (const m of pulled.keys()) if (m < now() - 3600e3) pulled.delete(m);
  }
  const colOut = (t, c) => {     // averaged per minute; levels under MIN_QTY are left out
    const avg = m => [...m].map(([k, q]) => [k, +(q / c.n).toFixed(3)]).filter(x => x[1] >= MIN_QTY);
    return { t, b: avg(c.b), a: avg(c.a) };
  };
  const candleOut = c => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: +c.v.toFixed(3), fp: [...c.fp].map(([k, f]) => [k, +f[0].toFixed(3), +f[1].toFixed(3)]) });
  function snapshot(since = 0) { // everything that changed since `since` (the current minute is always included)
    prune();
    const s = minute(since) - 60e3;
    return {
      now: now(), step: STEP, status,
      heat: [...heat].filter(([t]) => t >= s).sort((x, y) => x[0] - y[0]).map(([t, c]) => colOut(t, c)),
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
    try { const s = snapshot(0); fs.writeFileSync(file, JSON.stringify({ saved: now(), heat: s.heat, candles: s.candles, liq: s.liq, ev: s.ev, whale })); } catch (e) { /* disk full or locked: keep running */ }
  }
  function load() {
    if (!file || !fs || !fs.existsSync(file)) return;
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (now() - d.saved > KEEP) return;
      for (const c of d.heat) heat.set(c.t, { n: 1, b: new Map(c.b), a: new Map(c.a) });
      for (const c of d.candles) candles.set(c.t, { ...c, fp: new Map(c.fp.map(([k, b, s]) => [k, [b, s]])) });
      liq = d.liq || []; ev = d.ev || []; whale = d.whale || [];
    } catch (e) { /* broken file: start fresh */ }
  }
  return { onDepth, onTrade, onLiq, backfill, seedKlines, snapshot, whales, save, load, prune, status };
}

// Live feed from Binance USDT-M futures: websocket for trades + liquidations, REST for the order book every 5 s.
function start(rec, log = console.log, opt = {}) {   // opt.light: the website on a phone, a smaller spot book less often
  const SYM = 'BTCUSDT', getJ = u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const seed = () => getJ(`https://fapi.binance.com/fapi/v1/klines?symbol=${SYM}&interval=1m&limit=360`).then(r => { rec.seedKlines(r); rec.status.seed = 'ok'; }).catch(e => { rec.status.seed = 'грешка ' + (e.message || e); setTimeout(seed, 30e3); });   // the cloud server may start before its network is up: try again
  seed();
  // after a restart the whales of the last 6 hours are read again from Binance, newest first, slowly enough to stay far under its limits
  const sleep = ms => new Promise(r => setTimeout(r, ms)), CH = 45 * 60e3;   // Binance gives trades by time only in windows under an hour
  const fillPast = async () => {   // gentle on purpose: the cloud server shares its address with others, and Binance blocks an address that asks too much
    const end = rec.status.since; rec.status.fill = 'чете';
    for (let i = 0; i < 8; i++) { const b = end - i * CH, a = b - CH; let rows = [], from = null, fails = 0;
      for (;;) {
        let d; try { d = await getJ(`https://fapi.binance.com/fapi/v1/aggTrades?symbol=${SYM}&limit=1000&` + (from == null ? `startTime=${a}&endTime=${b - 1}` : `fromId=${from}`)); }
        catch (e) { const code = String(e.message || e); if (code === '429' || code === '418' || code === '403') { rec.status.fill = 'спряно: Binance ограничи заявките (' + code + ')'; return; }   // never push against a limit
          if (++fails > 5) { rec.status.fill = 'спряно: няма връзка (' + code + ')'; return; } await sleep(60e3); continue; }
        const inw = d.filter(x => x.T < b); for (const x of inw) rows.push({ p: x.p, q: x.q, T: x.T, m: x.m });
        if (d.length < 1000 || inw.length < d.length) break; from = d[d.length - 1].a + 1; await sleep(2500);
      }
      rec.backfill(rows); rec.status.filled = a; await sleep(2500);
    }
    rec.status.fill = 'готово';
  };
  if (typeof window === 'undefined' && !opt.light) setTimeout(fillPast, 20e3);   // the server only, and after the candles and the book have started
  // order book = Binance futures (1000 levels, about ±0.2%) + Binance spot (5000 levels, much wider), summed per $10
  let spot = { bids: [], asks: [] }, spotAt = 0;
  const depth = async () => {
    try {
      if (Date.now() - spotAt > (opt.light ? 15e3 : 10e3)) { spotAt = Date.now(); getJ(`https://api.binance.com/api/v3/depth?symbol=${SYM}&limit=${opt.light ? 1000 : 5000}`).then(d => { spot = d; }).catch(() => {}); }
      const f = await getJ(`https://fapi.binance.com/fapi/v1/depth?symbol=${SYM}&limit=1000`);
      rec.onDepth({ bids: f.bids.concat(spot.bids), asks: f.asks.concat(spot.asks) });
    } catch (e) { rec.status.depth = 'няма връзка'; }
  };
  depth(); setInterval(depth, 5000);
  let ws = null, lastMsg = 0, wait = 1000;
  const connect = () => {
    if (typeof WebSocket === 'undefined') { rec.status.trades = rec.status.liq = 'нужен е по-нов Node.js'; return; }
    ws = new WebSocket(`wss://fstream.binance.com/market/stream?streams=${SYM.toLowerCase()}@aggTrade/${SYM.toLowerCase()}@forceOrder`);   // routed /market path (Binance change, 2026)
    ws.onopen = () => { wait = 1000; rec.status.trades = 'свързан, чакам сделки'; log('Снопове: връзка с Binance - OK'); };
    ws.onmessage = ev => {
      lastMsg = Date.now();
      try { const m = JSON.parse(ev.data), d = m.data; if (!d) return; if (d.e === 'aggTrade') rec.onTrade(d); else if (d.e === 'forceOrder') rec.onLiq(d.o); } catch (e) {}
    };
    ws.onclose = () => { rec.status.trades = 'свързвам отново'; setTimeout(connect, wait); wait = Math.min(wait * 2, 30000); };
    ws.onerror = () => { try { ws.close(); } catch (e) {} };
  };
  connect();
  setInterval(() => { if (lastMsg && Date.now() - lastMsg > 60e3) { lastMsg = 0; try { ws.close(); } catch (e) {} } }, 15e3);   // silent socket: reconnect
  setInterval(() => { rec.prune(); rec.save(); }, 60e3);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createRecorder, start, STEP };
else window.AMSLive = { createRecorder, start, STEP };
