// Китовете на Binance: една пазарна поръчка = сделките с точно една и съща милисекунда и посока.
// Съседна милисекунда е друга поръчка (проверено срещу сделките на Binance на 05.12.2026).
const { createRecorder } = require('../live.js');
let ok = 0, all = 0; const check = (name, cond) => { all++; if (cond) ok++; console.log((cond ? 'PASS ' : 'FAIL ') + name); };
const r = createRecorder({ wmin: 100e3 }), T = 1796483000000;
const tr = (t, p, q, sell) => r.onTrade({ T: t, p: String(p), q: String(q), m: sell });
// 15:41:07.050: малки продажби в .050 и .051, голямата поръчка от 14,778 BTC в .052
tr(T, 42500, 0.002, true); tr(T + 1, 42499, 0.041, true); tr(T + 2, 42498, 10, true); tr(T + 2, 42497, 4.778, true);
tr(T + 3, 42497, 0.004, true); tr(T + 10, 42600, 3, false);   // after it: another millisecond and a buy, so the sell is closed
const w = r.whales(0).whale;
check('една поръчка в една милисекунда: 14,778 BTC', w.some(x => x.t === T + 2 && x.q === 14.778 && x.side === 'sell'));
check('чуждите сделки от съседните милисекунди не са залепени', !w.some(x => x.q > 14.778));
check('цената е средната на поръчката', w.some(x => x.t === T + 2 && Math.abs(x.p - (42498 * 10 + 42497 * 4.778) / 14.778) < 0.1));
r.backfill([{ T: T + 100, p: '42500', q: '3', m: true }, { T: T + 101, p: '42500', q: '3', m: true }]);
check('попълването след рестарт: две милисекунди са две поръчки, никоя не стига 250 хил $', !r.whales(0).whale.some(x => x.t === T + 100 && x.q === 6));
console.log(`ОБЩО: ${ok} / ${all}`); process.exit(ok === all ? 0 : 1);
