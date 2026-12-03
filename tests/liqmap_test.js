// Тест на математиката на картата на ликвидациите (liqmap.js): node tests/liqmap_test.js
global.window = {}; global.setInterval = () => 0; require('../liqmap.js');
const { _step: step, _mk: mk } = window.amsLiqMap, m = mk('BTCUSDT'); m.step = 50; let ok = 0, all = 0;
const t = (c, s) => { all++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + s); };
step(m, 1000, 50000, 50000, 50000, 0.5);                       // начало: само запомня позициите
step(m, 1100, 50000, 49990, 50010, 0.5);                       // +100 BTC отворени на 50 000
const L = [...m.L].sort((a, b) => b[0] - a[0]), S = [...m.S].sort((a, b) => a[0] - b[0]);
t(L[0][0] === 49700, '100x лонг изгаря на ~49 700 (−0,6%), получи ' + L[0][0]);
t(S[0][0] === 50300, '100x шорт изгаря на ~50 300 (+0,6%), получи ' + S[0][0]);
t(Math.round([...m.L.values()].reduce((a, v) => a + v, 0)) === 5e6, 'лонговете са 100 BTC × 50 000 = 5 млн $');
step(m, 1100, 49600, 49600, 50000, 0.5);                       // цената слиза до 49 600: 100x лонговете изгарят
t(!m.L.has(49700) && m.L.size === 4, 'след слизане до 49 600 нивото 49 700 изчезва');
step(m, 550, 49600, 49600, 49600, 0.5);                        // половината позиции затворени
t(Math.round([...m.S.values()].reduce((a, v) => a + v, 0)) === 2.5e6, 'при −50% позиции шортовете се свиват наполовина');
console.log('ОБЩО:', ok, '/', all); process.exit(ok === all ? 0 : 1);
