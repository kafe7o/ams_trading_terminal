// Тест на сглобяването на китовете от другите борси (xwhale.js) с фалшиви потоци: node tests/xwhale_test.js
const socks = [];
global.WebSocket = class { constructor(url) { this.url = url; this.readyState = 1; socks.push(this); setTimeout(() => this.onopen && this.onopen(), 5); } send() {} close() {} };
const { createX } = require('../xwhale.js'); const X = createX({ min: 100e3 }); X.start();
const ws = name => socks.find(s => s.url.includes(name)), msg = (s, d) => s.onmessage({ data: JSON.stringify(d) });
let ok = 0, all = 0; const t = (c, m) => { all++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
setTimeout(() => {
  const now = Date.now();
  for (let i = 0; i < 5; i++) msg(ws('coinbase'), { type: 'match', taker_order_id: 'A1', side: 'sell', size: '0.5', price: '60000', time: new Date(now).toISOString() });   // 5 парчета = 2,5 BTC = 150 000 $, купувач
  msg(ws('bybit'), { topic: 'publicTrade.BTCUSDT', data: [{ T: now, S: 'Sell', v: '1', p: '60000' }, { T: now, S: 'Sell', v: '1', p: '59990' }] });                     // 2 парчета в една милисекунда = ~120 000 $
  msg(ws('okx'), { arg: {}, data: [{ ts: String(now), side: 'buy', sz: '100', px: '60000' }] });                                                                         // 100 договора = 1 BTC = 60 000 $: под прага
  msg(ws('stream.binance.com'), { e: 'aggTrade', T: now, m: false, q: '3', p: '60000' });                                                                               // 180 000 $ купувач
  setTimeout(() => {
    const W = X.whales(0).whale, by = ex => W.filter(x => x.ex === ex);
    t(by('Coinbase').length === 1 && Math.round(by('Coinbase')[0].u) === 150000 && by('Coinbase')[0].side === 'buy', 'Coinbase: 5 парчета на една поръчка = една покупка за 150 000 $');
    t(by('Bybit').length === 1 && by('Bybit')[0].side === 'sell' && Math.abs(by('Bybit')[0].q - 2) < 1e-9, 'Bybit: 2 парчета в една милисекунда = една продажба от 2 BTC');
    t(by('OKX').length === 0, 'OKX: 60 000 $ е под прага от 100 000 $');
    t(by('Binance спот').length === 1 && by('Binance спот')[0].side === 'buy', 'Binance спот: m=false е купувач');
    t(X.status.Coinbase.st === 'на живо' && X.status.Bitget.st === 'свързвам', 'статусите: Coinbase на живо, Bitget още без сделки');
    const Y = createX(); t(Y.restore(W) === W.length && Y.restore(W) === 0, 'пренасяне при Deploy: всички веднъж, без повторения'); Y.off();
    console.log('ОБЩО:', ok, '/', all); X.off(); process.exit(ok === all ? 0 : 1);
  }, 1500);
}, 50);
