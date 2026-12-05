// AMS терминал - китовете на BTC от другите борси: Bybit, OKX, Coinbase, Bitget, Hyperliquid, Deribit, Kraken, Bitfinex и спота на Binance, Bybit и OKX (Binance фючърсите ги записва live.js).
// Работи и на сървъра (денонощно), и в браузъра (резерва за борса, която блокира сървъра).
// На тези борси една голяма пазарна поръчка идва като много малки сделки: сглобява ги обратно в една
// (Coinbase по номера на поръчката на купувача/продавача, другите по борса, посока и милисекунда).
// One instrument's map of where it trades (a missing key = it does not trade there and is not shown at all).
// okx.ct = how much of the coin one contract is; deribit.inv = the amount comes in dollars (BTC-PERPETUAL), otherwise in the coin itself.
function mkXEX(m) {
  const X = {};
  if (m.bybit) X.Bybit = ['wss://stream.bybit.com/v5/public/linear', { op: 'subscribe', args: ['publicTrade.' + m.bybit] }, '{"op":"ping"}',
    (d, put) => { if (d.topic && d.data) for (const x of d.data) put(x.T + x.S, +x.T, x.S === 'Buy' ? 'buy' : 'sell', +x.v, +x.p); }];
  if (m.okx) X.OKX = ['wss://ws.okx.com:8443/ws/v5/public', { op: 'subscribe', args: [{ channel: 'trades', instId: m.okx.id }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.sz * m.okx.ct, +x.px); }];   // договори × размера на един договор
  if (m.coinbase) X.Coinbase = ['wss://ws-feed.exchange.coinbase.com', { type: 'subscribe', product_ids: [m.coinbase], channels: ['matches'] }, null,
    (d, put) => { if (d.type === 'match') put(d.taker_order_id, Date.parse(d.time), d.side === 'sell' ? 'buy' : 'sell', +d.size, +d.price); }];   // side е на чакащата поръчка
  if (m.bitget) X.Bitget = ['wss://ws.bitget.com/v2/ws/public', { op: 'subscribe', args: [{ instType: 'USDT-FUTURES', channel: 'trade', instId: m.bitget }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.size, +x.price); }];
  if (m.binSpot) X['Binance спот'] = ['wss://stream.binance.com:9443/ws/' + m.binSpot.toLowerCase() + '@aggTrade', null, null,
    (d, put) => { if (d.e === 'aggTrade') put(d.T + (d.m ? 's' : 'b'), +d.T, d.m ? 'sell' : 'buy', +d.q, +d.p); }];
  // checked live on 05.12.2026: the side is the one who hit (bought or sold at the market) on every one of them
  if (m.hl) X.Hyperliquid = ['wss://api.hyperliquid.xyz/ws', { method: 'subscribe', subscription: { type: 'trades', coin: m.hl } }, '{"method":"ping"}',
    (d, put) => { if (d.channel === 'trades' && d.data) for (const x of d.data) put(x.time + x.side, +x.time, x.side === 'B' ? 'buy' : 'sell', +x.sz, +x.px); }];   // B = купувачът удари
  if (m.deribit) X.Deribit = ['wss://www.deribit.com/ws/api/v2', { jsonrpc: '2.0', id: 1, method: 'public/subscribe', params: { channels: ['trades.' + m.deribit.id + '.100ms'] } }, '{"jsonrpc":"2.0","id":9,"method":"public/test"}',
    (d, put) => { if (d.method === 'subscription' && d.params && d.params.data) for (const x of d.params.data) put(x.timestamp + x.direction, +x.timestamp, x.direction, m.deribit.inv ? +x.amount / +x.price : +x.amount, +x.price); }];
  if (m.kraken) X.Kraken = ['wss://ws.kraken.com/v2', { method: 'subscribe', params: { channel: 'trade', symbol: [m.kraken] } }, '{"method":"ping"}',
    (d, put) => { if (d.channel === 'trade' && d.type === 'update' && d.data) for (const x of d.data) put(x.timestamp + x.side, Date.parse(x.timestamp), x.side, +x.qty, +x.price); }];
  if (m.bitfinex) X.Bitfinex = ['wss://api-pub.bitfinex.com/ws/2', { event: 'subscribe', channel: 'trades', symbol: m.bitfinex }, '{"event":"ping","cid":1}',
    (d, put) => { if (Array.isArray(d) && d[1] === 'te' && Array.isArray(d[2])) { const [, t, a, p] = d[2]; put(t + (a > 0 ? 'b' : 's'), +t, a > 0 ? 'buy' : 'sell', Math.abs(a), +p); } }];   // минус = продажба
  if (m.bybitSpot) X['Bybit спот'] = ['wss://stream.bybit.com/v5/public/spot', { op: 'subscribe', args: ['publicTrade.' + m.bybitSpot] }, '{"op":"ping"}',
    (d, put) => { if (d.topic && d.data) for (const x of d.data) put(x.T + x.S, +x.T, x.S === 'Buy' ? 'buy' : 'sell', +x.v, +x.p); }];
  if (m.okxSpot) X['OKX спот'] = ['wss://ws.okx.com:8443/ws/v5/public', { op: 'subscribe', args: [{ channel: 'trades', instId: m.okxSpot }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.sz, +x.px); }];   // спотът е в монети, не в договори
  return X;
}
const XEX = mkXEX({ bybit: 'BTCUSDT', okx: { id: 'BTC-USDT-SWAP', ct: 0.01 }, coinbase: 'BTC-USD', bitget: 'BTCUSDT', binSpot: 'BTCUSDT', hl: 'BTC', deribit: { id: 'BTC-PERPETUAL', inv: true },
  kraken: 'BTC/USD', bitfinex: 'tBTCUSD', bybitSpot: 'BTCUSDT', okxSpot: 'BTC-USDT' });

// ---------- any other instrument: where else does exactly the same thing trade? Asked from the browser (each exchange's public list).
// A name match alone is not enough (CVX is a coin on Binance and Chevron on Hyperliquid): the price there must be within 1% of the chart's.
// the same company or commodity under another exchange's name (checked one by one on 05.12.2026; the price must still match)
const ALIAS = { XAU: ['GOLD'], XAG: ['SILVER'], XPT: ['PLATINUM'], XPD: ['PALLADIUM'], CL: ['WTIOIL'], BZ: ['BRENTOIL'], COPPER: ['XCU'], NATGAS: ['NG'], SKHYNIX: ['SKHX'], SAMSUNG: ['SMSN'],
  NOK: ['NOKIA'], GIGADEV: ['GIGADEVICE'], ANT: ['ANTHROPIC'], FOXCONN: ['HONHAI'], HK0700: ['TENCENTHKD', 'TENCENT'], HK1810: ['XIAOMIHKD', 'XIAOMI'], HK0992: ['LENOVOHKD', 'LENOVO'],
  QNT: ['QUANT'], PUMP: ['PUMPFUN'], '龙虾': ['LONGXIA'], '牛来': ['NIULAI'] };
let LS = null, LSat = 0;
async function lists() {   // every exchange's list with prices, kept for 10 minutes
  if (LS && Date.now() - LSat < 600e3) return LS;
  const j = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  const hp = b => fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [byL, byS, okI, okT, okS, bg, cb, kr, db, bs, hm, hx] = await Promise.all([j('https://api.bybit.com/v5/market/tickers?category=linear'), j('https://api.bybit.com/v5/market/tickers?category=spot'),
    j('https://www.okx.com/api/v5/public/instruments?instType=SWAP'), j('https://www.okx.com/api/v5/market/tickers?instType=SWAP'), j('https://www.okx.com/api/v5/market/tickers?instType=SPOT'),
    j('https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES'), j('https://api.exchange.coinbase.com/products'), j('https://api.kraken.com/0/public/AssetPairs'),
    Promise.all(['USDC', 'BTC', 'ETH'].map(c => j(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${c}&kind=future`))), j('https://api.binance.com/api/v3/ticker/price'), hp({ type: 'metaAndAssetCtxs' }), hp({ type: 'metaAndAssetCtxs', dex: 'xyz' })]);
  const map = (a, k, v) => new Map((a || []).map(x => [k(x), v(x)]));
  const hl = (r, pre) => { const o = new Map(); if (r) r[0].universe.forEach((u, i) => { const c = r[1][i]; if (!u.isDelisted && +c.dayNtlVlm > 0) o.set(u.name.slice(pre), +c.markPx); }); return o; };
  const okct = map(okI && okI.data, x => x.instId, x => x.ctValCcy && x.ctType === 'linear' ? +x.ctVal : 0);
  LS = { byL: map(byL && byL.result.list, x => x.symbol, x => +x.lastPrice), byS: map(byS && byS.result.list, x => x.symbol, x => +x.lastPrice),
    okT: map(okT && okT.data, x => x.instId, x => +x.last), okS: map(okS && okS.data, x => x.instId, x => +x.last), okct,
    bg: map(bg && bg.data, x => x.symbol, x => +x.lastPr), cb: new Set((cb || []).filter(x => x.status === 'online').map(x => x.id)),
    kr: map(kr && Object.values(kr.result || {}), x => x.wsname, x => x.altname), db: new Map((db || []).flatMap(r => (r && r.result) || []).map(x => [x.instrument_name, +x.mark_price])),   // one request per currency, not one per instrument (Deribit limits many in a row)
    bs: map(bs, x => x.symbol, x => +x.price), hm: hl(hm, 0), hx: hl(hx, 4) };
  LSat = Date.now(); return LS;
}
// base = the contract's coin or stock on Binance (NVDA, ETH, XAU, 1000PEPE), coin = whether it is a cryptocurrency, ref = the chart's live price
async function discover(base, coin, ref) {
  const L = await lists(), j = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  const ok = p => p > 0 && ref > 0 && Math.abs(p / ref - 1) < 0.01;
  const names = [base, ...(ALIAS[base] || [])]; if (!coin && /..X$/.test(base)) names.push(base.slice(0, -1));   // Binance adds an X when a stock's ticker is taken by a coin: QNTX = QNT, BBX = BlackBerry, STXX = Seagate
  const k1000 = /^1000/.test(base) ? base.slice(4) : null, m = {}; if (coin && k1000) names.push(k1000 + '1000');   // Bybit: SHIB1000 = 1000SHIB
  for (const n of names) {
    for (const x of coin ? [n] : [n, n + 'STOCK']) {   // Bybit and Bitget write GMESTOCK, APPSTOCK... when the plain name is a coin
      if (!m.bybit && ok(L.byL.get(x + 'USDT'))) m.bybit = x + 'USDT';
      if (!m.bitget && ok(L.bg.get(x + 'USDT'))) m.bitget = x + 'USDT'; }
    if (!m.okx && L.okct.get(n + '-USDT-SWAP') > 0 && ok(L.okT.get(n + '-USDT-SWAP'))) m.okx = { id: n + '-USDT-SWAP', ct: L.okct.get(n + '-USDT-SWAP') };
    if (!m.hl) { const h = coin ? L.hm : L.hx, c = coin && k1000 ? 'k' + k1000 : n; if (ok(h.get(c))) m.hl = coin ? c : 'xyz:' + c; }
    if (coin) {
      if (!m.binSpot && ok(L.bs.get(n + 'USDT'))) m.binSpot = n + 'USDT';
      if (!m.bybitSpot && ok(L.byS.get(n + 'USDT'))) m.bybitSpot = n + 'USDT';
      if (!m.okxSpot && ok(L.okS.get(n + '-USDT'))) m.okxSpot = n + '-USDT';
    }
  }
  // these two lists have no prices: the price is asked for the one match
  const chk = async (u, f) => { for (let k = 0; k < 2; k++) { const d = await j(u); if (d) { try { return ok(f(d)); } catch (e) { return false; } } await new Promise(r => setTimeout(r, 800)); } return false; };   // a failed request is tried once more: it must not quietly drop the exchange
  const n0 = coin && k1000 ? k1000 : base, jobs = [];
  if (coin && L.cb.has(n0 + '-USD') && !k1000) jobs.push(chk(`https://api.exchange.coinbase.com/products/${n0}-USD/ticker`, d => +d.price).then(v => { if (v) m.coinbase = n0 + '-USD'; }));
  const kw = (base === 'DOGE' ? 'XDG' : base) + '/USD';
  if (coin && L.kr.has(kw)) jobs.push(chk('https://api.kraken.com/0/public/Ticker?pair=' + L.kr.get(kw), d => +Object.values(d.result)[0].c[0]).then(v => { if (v) m.kraken = base + '/USD'; }));
  for (const n of names) for (const [id, inv] of [[n + '-PERPETUAL', true], [n + '_USDC-PERPETUAL', false]]) if (ok(L.db.get(id)) && (!m.deribit || inv)) m.deribit = { id, inv };
  await Promise.all(jobs);
  return m;
}

function createX(opt = {}) {
  const EX = opt.ex || XEX, MIN = opt.min || 100e3, KEEP = opt.keep || 6 * 3600e3, W = new Map(), grp = new Map(), status = {}, socks = {}, t0 = Date.now();
  const put = ex => (key, t, side, q, p) => { if (!(q > 0) || !(p > 0) || !isFinite(t)) return; const k = ex + '|' + key; let g = grp.get(k);
    if (!g) { g = { ex, k, t, side, q: 0, pq: 0, at: 0 }; grp.set(k, g); } g.q += q; g.pq += p * q; g.at = Date.now(); const s = status[ex]; s.n++; s.last = Date.now(); if (s.st !== 'на живо') s.st = 'на живо'; };
  const flush = setInterval(() => { const now = Date.now();
    for (const [k, g] of grp) if (now - g.at > (g.ex === 'Coinbase' ? 1200 : 400)) { grp.delete(k); const p = g.pq / g.q, u = p * g.q; if (u >= MIN) W.set(g.k + '|' + g.t, { k: g.k + '|' + g.t, t: g.t, p, q: g.q, u, side: g.side, ex: g.ex }); }
    for (const [k, x] of W) if (x.t < now - KEEP) W.delete(k);
    for (const s of Object.values(status)) if (s.st === 'на живо' && now - s.last > 120e3) s.st = 'няма сделки от 2 мин'; }, 250);
  const pinger = setInterval(() => { for (const [ex, ws] of Object.entries(socks)) { const ping = EX[ex][2]; if (ws && ws.readyState === 1 && ping) try { ws.send(ping); } catch (e) {} } }, 20e3);
  function open(ex) {
    if (socks[ex] || stopped) return; const [url, sub, , on] = EX[ex], s = status[ex] || (status[ex] = { st: 'свързвам', n: 0, last: 0, err: '' }); let ws;
    try { ws = new WebSocket(url); } catch (e) { s.st = 'не тръгва'; s.err = String(e.message || e).slice(0, 80); return; } socks[ex] = ws; const p = put(ex);
    ws.onopen = () => { if (sub) ws.send(JSON.stringify(sub)); };
    ws.onmessage = e => { const raw = typeof e.data === 'string' ? e.data : String(e.data); if (raw === 'pong') return; try { on(JSON.parse(raw), p); } catch (x) {} };
    ws.onerror = e => { s.err = String((e && (e.message || e.error && e.error.message)) || 'грешка').slice(0, 80); };
    ws.onclose = e => { socks[ex] = null; if (stopped) return; s.st = s.n ? 'прекъсна, свързвам пак' : 'не пуска (' + (e && e.code) + (s.err ? ', ' + s.err : '') + ')'; setTimeout(() => open(ex), s.n ? 5000 : 30e3); };
  }
  let stopped = false;
  return {
    status, t0, ex: EX,
    start(list = Object.keys(EX)) { for (const ex of list) { if (!status[ex]) status[ex] = { st: 'свързвам', n: 0, last: 0, err: '' }; open(ex); } },
    stop(list = Object.keys(EX)) { for (const ex of list) { const ws = socks[ex]; if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} socks[ex] = null; } delete status[ex]; } },
    whales(since = 0) { const out = []; for (const x of W.values()) if (x.t > since) out.push(x); return { now: Date.now(), since: t0, whale: out, status }; },
    restore(list) { let n = 0; for (const x of list || []) if (x && x.k && x.t > Date.now() - KEEP && !W.has(x.k)) { W.set(x.k, x); n++; } return n; },
    get size() { return W.size; },
    off() { stopped = true; clearInterval(flush); clearInterval(pinger); this.stop(); },
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createX, XEX, mkXEX };
else window.AMSX = { createX, XEX, mkXEX, discover };
