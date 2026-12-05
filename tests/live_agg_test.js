// Книга на живо: поетапното преизчисляване (само промененото) трябва да дава точно същото като пълното, при всяка секунда.
// Логиката се взима направо от live_view.js и се храни със случайни данни: нови минути, промени в текущата, отпадане на старите.
const fs = require('fs'), src = fs.readFileSync(__dirname + '/../live_view.js', 'utf8');
const pick = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error('не намерих ' + from); return src.slice(a, b); };
const code = pick('const mkD = ', '\nconst DB') + '\n' + pick('function take(', '\nasync function pullBTC') + '\n' + pick('let AG = null;', '\n\n// colour scale');
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const run = (rnd, TF) => new Function('rnd', 'TF', `
  let D, V = { tf: TF, barW: 16 }, HIST = new Map(), bars = [], heatAgg = new Map(), FINE = [], fineR = 0, dirty = true;
  const loadHist = () => {}, beep = () => {}, fineRes = () => 1;
  ${code}
  D = mkD(); const T0 = 1796000000000, col = () => { const m = new Map(); for (let i = 0; i < 6; i++) m.set(42000 + Math.floor(rnd() * 20) * 10, +(rnd() * 5).toFixed(3)); return [...m]; };
  const cnd = t => ({ t, o: 42000, h: 42100 + rnd() * 50, l: 41900 - rnd() * 50, c: 42000 + rnd() * 20, v: rnd() * 10, fp: [[42000, rnd(), rnd()], [42010, rnd(), rnd()]] });
  const snap = (now, ts, h5 = []) => ({ now, heat: ts.map(t => ({ t, b: col(), a: col() })), heat5: h5.map(t => ({ t, b: col(), a: col() })), candles: ts.map(cnd), liq: [], ev: [], book: { b: [], a: [] }, status: {}, step: 10 });
  const kl = []; for (let i = -400; i < 2000; i++) { const t = T0 + i * TF * 60e3; kl.push({ t, o: 42000, h: 42100, l: 41900, c: 42050, v: 5 }); } HIST.set(TF, kl);   // Binance's history behind and under the record
  const dump = () => JSON.stringify({ bars: bars.map(b => [b.t, b.o, b.h, b.l, b.c, +b.v.toFixed(9), b.buy, b.sell, b.poc, [...b.fp]]), H: [...heatAgg].map(([t, x]) => [t, [...x.b].sort(), [...x.a].sort()]).sort((a, b) => a[0] - b[0]), F: FINE.map(([t, x]) => [t, [...x.b].sort(), [...x.a].sort()]) });
  // 6 hours of minutes and 5-minute columns behind them, then every step: a new second, sometimes a new minute, the oldest minutes drop out, the 5-minute edge refills
  const ts0 = [], h50 = []; for (let i = 0; i < 360; i++) ts0.push(T0 + i * 60e3); for (let i = -60; i < 0; i++) h50.push(T0 + i * 300e3);
  let now = T0 + 360 * 60e3; take(D, snap(now, ts0, h50), false); aggregate();
  let bad = 0, n = 0;
  for (let s = 0; s < 120; s++) { now += 20e3 + Math.floor(rnd() * 60e3); const m = Math.floor(now / 60e3) * 60e3, edge = Math.floor((now - 6 * 3600e3) / 300e3) * 300e3;
    take(D, snap(now, rnd() < 0.3 ? [m - 60e3, m] : [m], rnd() < 0.5 ? [edge, edge - 300e3] : []), true);
    if (s === 80) { now += 3 * 3600e3; take(D, snap(now, [Math.floor(now / 60e3) * 60e3]), true); }   // a big jump: many minutes drop out at once
    aggregate(); const inc = dump(); AG = null; aggregate(); const all = dump(); n++; if (inc !== all) bad++; }
  return { n, bad };`)(rnd, TF);
let ok = 0; const TFS = [1, 5, 15, 60, 240, 1440];
for (const tf of TFS) { const r = run(rnd, tf); if (r.bad === 0) ok++; console.log((r.bad === 0 ? 'PASS ' : 'FAIL ') + `${tf}m: поетапно = пълно преизчисляване в ${r.n - r.bad} от ${r.n} стъпки`); }
console.log(`ОБЩО: ${ok} / ${TFS.length}`); process.exit(ok === TFS.length ? 0 : 1);
