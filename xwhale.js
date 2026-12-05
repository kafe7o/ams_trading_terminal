// AMS терминал - китовете на BTC от другите борси: Bybit, OKX, Coinbase, Bitget, Hyperliquid, Deribit, Kraken, Bitfinex и спота на Binance, Bybit и OKX (Binance фючърсите ги записва live.js).
// Работи и на сървъра (денонощно), и в браузъра (резерва за борса, която блокира сървъра).
// На тези борси една голяма пазарна поръчка идва като много малки сделки: сглобява ги обратно в една
// (Coinbase по номера на поръчката на купувача/продавача, другите по борса, посока и милисекунда).
const XEX = {
  Bybit: ['wss://stream.bybit.com/v5/public/linear', { op: 'subscribe', args: ['publicTrade.BTCUSDT'] }, '{"op":"ping"}',
    (d, put) => { if (d.topic && d.data) for (const x of d.data) put(x.T + x.S, +x.T, x.S === 'Buy' ? 'buy' : 'sell', +x.v, +x.p); }],
  OKX: ['wss://ws.okx.com:8443/ws/v5/public', { op: 'subscribe', args: [{ channel: 'trades', instId: 'BTC-USDT-SWAP' }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.sz * 0.01, +x.px); }],   // 1 договор = 0,01 BTC
  Coinbase: ['wss://ws-feed.exchange.coinbase.com', { type: 'subscribe', product_ids: ['BTC-USD'], channels: ['matches'] }, null,
    (d, put) => { if (d.type === 'match') put(d.taker_order_id, Date.parse(d.time), d.side === 'sell' ? 'buy' : 'sell', +d.size, +d.price); }],   // side е на чакащата поръчка
  Bitget: ['wss://ws.bitget.com/v2/ws/public', { op: 'subscribe', args: [{ instType: 'USDT-FUTURES', channel: 'trade', instId: 'BTCUSDT' }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.size, +x.price); }],
  'Binance спот': ['wss://stream.binance.com:9443/ws/btcusdt@aggTrade', null, null,
    (d, put) => { if (d.e === 'aggTrade') put(d.T + (d.m ? 's' : 'b'), +d.T, d.m ? 'sell' : 'buy', +d.q, +d.p); }],
  // checked live on 05.12.2026: the side is the one who hit (bought or sold at the market) on every one of them
  Hyperliquid: ['wss://api.hyperliquid.xyz/ws', { method: 'subscribe', subscription: { type: 'trades', coin: 'BTC' } }, '{"method":"ping"}',
    (d, put) => { if (d.channel === 'trades' && d.data) for (const x of d.data) put(x.time + x.side, +x.time, x.side === 'B' ? 'buy' : 'sell', +x.sz, +x.px); }],   // B = купувачът удари
  Deribit: ['wss://www.deribit.com/ws/api/v2', { jsonrpc: '2.0', id: 1, method: 'public/subscribe', params: { channels: ['trades.BTC-PERPETUAL.100ms'] } }, '{"jsonrpc":"2.0","id":9,"method":"public/test"}',
    (d, put) => { if (d.method === 'subscription' && d.params && d.params.data) for (const x of d.params.data) put(x.timestamp + x.direction, +x.timestamp, x.direction, +x.amount / +x.price, +x.price); }],   // amount е в долари
  Kraken: ['wss://ws.kraken.com/v2', { method: 'subscribe', params: { channel: 'trade', symbol: ['BTC/USD'] } }, '{"method":"ping"}',
    (d, put) => { if (d.channel === 'trade' && d.type === 'update' && d.data) for (const x of d.data) put(x.timestamp + x.side, Date.parse(x.timestamp), x.side, +x.qty, +x.price); }],
  Bitfinex: ['wss://api-pub.bitfinex.com/ws/2', { event: 'subscribe', channel: 'trades', symbol: 'tBTCUSD' }, '{"event":"ping","cid":1}',
    (d, put) => { if (Array.isArray(d) && d[1] === 'te' && Array.isArray(d[2])) { const [, t, a, p] = d[2]; put(t + (a > 0 ? 'b' : 's'), +t, a > 0 ? 'buy' : 'sell', Math.abs(a), +p); } }],   // минус = продажба
  'Bybit спот': ['wss://stream.bybit.com/v5/public/spot', { op: 'subscribe', args: ['publicTrade.BTCUSDT'] }, '{"op":"ping"}',
    (d, put) => { if (d.topic && d.data) for (const x of d.data) put(x.T + x.S, +x.T, x.S === 'Buy' ? 'buy' : 'sell', +x.v, +x.p); }],
  'OKX спот': ['wss://ws.okx.com:8443/ws/v5/public', { op: 'subscribe', args: [{ channel: 'trades', instId: 'BTC-USDT' }] }, 'ping',
    (d, put) => { if (d.arg && d.data) for (const x of d.data) put(x.ts + x.side, +x.ts, x.side, +x.sz, +x.px); }],   // спотът е в BTC, не в договори
};
function createX(opt = {}) {
  const MIN = opt.min || 100e3, KEEP = opt.keep || 6 * 3600e3, W = new Map(), grp = new Map(), status = {}, socks = {}, t0 = Date.now();
  const put = ex => (key, t, side, q, p) => { if (!(q > 0) || !(p > 0) || !isFinite(t)) return; const k = ex + '|' + key; let g = grp.get(k);
    if (!g) { g = { ex, k, t, side, q: 0, pq: 0, at: 0 }; grp.set(k, g); } g.q += q; g.pq += p * q; g.at = Date.now(); const s = status[ex]; s.n++; s.last = Date.now(); if (s.st !== 'на живо') s.st = 'на живо'; };
  const flush = setInterval(() => { const now = Date.now();
    for (const [k, g] of grp) if (now - g.at > (g.ex === 'Coinbase' ? 1200 : 400)) { grp.delete(k); const p = g.pq / g.q, u = p * g.q; if (u >= MIN) W.set(g.k + '|' + g.t, { k: g.k + '|' + g.t, t: g.t, p, q: g.q, u, side: g.side, ex: g.ex }); }
    for (const [k, x] of W) if (x.t < now - KEEP) W.delete(k);
    for (const s of Object.values(status)) if (s.st === 'на живо' && now - s.last > 120e3) s.st = 'няма сделки от 2 мин'; }, 250);
  const pinger = setInterval(() => { for (const [ex, ws] of Object.entries(socks)) { const ping = XEX[ex][2]; if (ws && ws.readyState === 1 && ping) try { ws.send(ping); } catch (e) {} } }, 20e3);
  function open(ex) {
    if (socks[ex] || stopped) return; const [url, sub, , on] = XEX[ex], s = status[ex] || (status[ex] = { st: 'свързвам', n: 0, last: 0, err: '' }); let ws;
    try { ws = new WebSocket(url); } catch (e) { s.st = 'не тръгва'; s.err = String(e.message || e).slice(0, 80); return; } socks[ex] = ws; const p = put(ex);
    ws.onopen = () => { if (sub) ws.send(JSON.stringify(sub)); };
    ws.onmessage = e => { const raw = typeof e.data === 'string' ? e.data : String(e.data); if (raw === 'pong') return; try { on(JSON.parse(raw), p); } catch (x) {} };
    ws.onerror = e => { s.err = String((e && (e.message || e.error && e.error.message)) || 'грешка').slice(0, 80); };
    ws.onclose = e => { socks[ex] = null; if (stopped) return; s.st = s.n ? 'прекъсна, свързвам пак' : 'не пуска (' + (e && e.code) + (s.err ? ', ' + s.err : '') + ')'; setTimeout(() => open(ex), s.n ? 5000 : 30e3); };
  }
  let stopped = false;
  return {
    status, t0,
    start(list = Object.keys(XEX)) { for (const ex of list) { if (!status[ex]) status[ex] = { st: 'свързвам', n: 0, last: 0, err: '' }; open(ex); } },
    stop(list = Object.keys(XEX)) { for (const ex of list) { const ws = socks[ex]; if (ws) { ws.onclose = null; try { ws.close(); } catch (e) {} socks[ex] = null; } delete status[ex]; } },
    whales(since = 0) { const out = []; for (const x of W.values()) if (x.t > since) out.push(x); return { now: Date.now(), since: t0, whale: out, status }; },
    restore(list) { let n = 0; for (const x of list || []) if (x && x.k && x.t > Date.now() - KEEP && !W.has(x.k)) { W.set(x.k, x); n++; } return n; },
    get size() { return W.size; },
    off() { stopped = true; clearInterval(flush); clearInterval(pinger); this.stop(); },
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createX, XEX };
else window.AMSX = { createX, XEX };
