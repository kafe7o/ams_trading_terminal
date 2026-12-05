// Книга на живо: поетапното преизчисляване (само промененото) трябва да дава точно същото като пълното, при всяка секунда.
// Логиката се взима направо от live_view.js и се храни със случайни данни: нови минути, промени в текущата, отпадане на старите.
const fs = require('fs'), src = fs.readFileSync(__dirname + '/../live_view.js', 'utf8');
const pick = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error('не намерих ' + from); return src.slice(a, b); };
const code = pick('const mkD = ', '\nconst DB') + '\n' + pick('function take(', '\nasync function pullBTC') + '\n' + pick('let AG = null;', '\n\n// colour scale');
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const run = new Function('rnd', `
  let D, V = { tf: 5, barW: 16 }, HIST = new Map(), bars = [], heatAgg = new Map(), FINE = [], fineR = 0, dirty = true;
  const loadHist = () => {}, beep = () => {}, fineRes = () => 1;
  ${code}
  D = mkD(); const T0 = 1796000000000, col = () => { const m = new Map(); for (let i = 0; i < 6; i++) m.set(42000 + Math.floor(rnd() * 20) * 10, +(rnd() * 5).toFixed(3)); return [...m]; };
  const cnd = t => ({ t, o: 42000, h: 42100 + rnd() * 50, l: 41900 - rnd() * 50, c: 42000 + rnd() * 20, v: rnd() * 10, fp: [[42000, rnd(), rnd()], [42010, rnd(), rnd()]] });
  const snap = (now, ts) => ({ now, heat: ts.map(t => ({ t, b: col(), a: col() })), heat5: [], candles: ts.map(cnd), liq: [], ev: [], book: { b: [], a: [] }, status: {}, step: 10 });
  const dump = () => JSON.stringify({ bars: bars.map(b => [b.t, b.o, b.h, b.l, b.c, +b.v.toFixed(9), b.buy, b.sell, b.poc, [...b.fp]]), H: [...heatAgg].map(([t, x]) => [t, [...x.b].sort(), [...x.a].sort()]).sort((a, b) => a[0] - b[0]), F: FINE.map(([t, x]) => [t, [...x.b].sort(), [...x.a].sort()]) });
  const ts0 = []; for (let i = 0; i < 60; i++) ts0.push(T0 + i * 60e3); take(D, snap(T0 + 60 * 60e3, ts0), false); aggregate();
  let bad = 0, n = 0, now = T0 + 60 * 60e3;
  for (let s = 0; s < 40; s++) { now += 20e3; const m = Math.floor(now / 60e3) * 60e3; take(D, snap(now, rnd() < 0.3 ? [m - 60e3, m] : [m]), true);
    if (s === 25) { now += 7 * 3600e3; take(D, snap(now, [Math.floor(now / 60e3) * 60e3]), true); }   // the window moves: the old minutes drop out
    aggregate(); const inc = dump(); AG = null; aggregate(); const all = dump(); n++; if (inc !== all) bad++; }
  return { n, bad };`);
const r = run(rnd);
console.log((r.bad === 0 ? 'PASS ' : 'FAIL ') + `поетапно = пълно преизчисляване в ${r.n - r.bad} от ${r.n} секунди`);
console.log(`ОБЩО: ${r.bad === 0 ? 1 : 0} / 1`); process.exit(r.bad === 0 ? 0 : 1);
