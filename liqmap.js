// AMS терминал - карта на бъдещите ликвидации (като CoinGlass/Hyblock): къде ще изгорят позициите, ако цената стигне дотам.
// Оценка по модел от безплатните данни на Binance, не истински позиции (Binance не ги дава на никого):
//  * всеки път, когато отворените позиции (open interest) растат, новите позиции се записват на цената в момента;
//    делът лонгове/шортове идва от това дали тогава са купували или продавали агресивно (taker buy/sell);
//  * за всяка позиция ликвидационната цена е сметната за ливъридж 5x-100x с поддържащ марж 0,4%;
//  * щом цената мине през някое ниво, позициите там изгарят и нивото изчезва; когато позициите намаляват, всички нива се свиват.
// Данните: 20 дни по час + последните 41 часа по 5 минути, после на живо на всеки 10 секунди.
{
const TIERS = [[100, 0.1], [50, 0.2], [25, 0.3], [10, 0.3], [5, 0.1]], MMR = 0.004, LIVE = 10e3;
const M = new Map();   // sym -> модел
const niceStep = x => { const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; };
const bn = p => window.ams && window.ams.bn ? window.ams.bn(p) : fetch('https://fapi.binance.com' + p).then(r => { if (!r.ok) throw new Error('Binance ' + r.status); return r.json(); });
function mk(sym) { return { sym, L: new Map(), S: new Map(), step: 0, oi: null, at: 0, ok: false, err: null, lo: Infinity, hi: -Infinity, f: 0.5, busy: false, last: 0 }; }
const bin = (m, p) => Math.round(p / m.step) * m.step;
function burn(m, lo, hi) {   // цената е минала от lo до hi: лонговете с ликвидация ≥ lo и шортовете с ликвидация ≤ hi изгарят
  for (const k of [...m.L.keys()]) if (k >= lo) m.L.delete(k);
  for (const k of [...m.S.keys()]) if (k <= hi) m.S.delete(k);
}
function step(m, oi, p, lo, hi, f) {
  burn(m, lo, hi);
  if (m.oi != null && m.oi > 0) {
    const d = oi - m.oi;
    if (d > 0) { const usd = d * p; for (const [lev, w] of TIERS) {
        const kl = bin(m, p * (1 - 1 / lev + MMR)), ks = bin(m, p * (1 + 1 / lev - MMR));
        m.L.set(kl, (m.L.get(kl) || 0) + usd * w * 2 * f); m.S.set(ks, (m.S.get(ks) || 0) + usd * w * 2 * (1 - f)); } }
    else if (d < 0) { const k = Math.max(0, 1 + d / m.oi); for (const B of [m.L, m.S]) for (const [x, v] of B) { const y = v * k; if (y < 1) B.delete(x); else B.set(x, y); } }
  }
  m.oi = oi;
}
async function load(m) {
  const S = m.sym, q = (path, per, lim) => bn(`${path}?symbol=${S}&${path.includes('klines') ? 'interval' : 'period'}=${per}&limit=${lim}`);
  const [oi1, k1, t1, oi5, k5, t5] = await Promise.all([q('/futures/data/openInterestHist', '1h', 500), q('/fapi/v1/klines', '1h', 500), q('/futures/data/takerlongshortRatio', '1h', 500).catch(() => []),
    q('/futures/data/openInterestHist', '5m', 500), q('/fapi/v1/klines', '5m', 500), q('/futures/data/takerlongshortRatio', '5m', 500).catch(() => [])]);
  if (!oi1.length || !k1.length) throw new Error('няма данни за отворените позиции');
  m.step = niceStep(+k1[k1.length - 1][4] * 0.001);
  const rows = (oi, k, tk, per, from, to) => { const K = new Map(k.map(x => [+x[0], x])), TK = new Map(tk.map(x => [+x.timestamp, x])), out = [];
    for (const o of oi) { const t = +o.timestamp; if (t < from || t >= to) continue; const b = K.get(t - per) || K.get(t); if (!b) continue; const x = TK.get(t) || TK.get(t - per), bv = x ? +x.buyVol : 0, sv = x ? +x.sellVol : 0;
      out.push({ t, oi: +o.sumOpenInterest, p: (+b[2] + +b[3] + +b[4]) / 3, lo: +b[3], hi: +b[2], f: bv + sv > 0 ? Math.min(0.8, Math.max(0.2, bv / (bv + sv))) : 0.5 }); }
    return out; };
  const cut = +oi5[0].timestamp, all = rows(oi1, k1, t1, 3600e3, 0, cut).concat(rows(oi5, k5, t5, 300e3, cut, Infinity));
  for (const r of all) { step(m, r.oi, r.p, r.lo, r.hi, r.f); m.f = r.f; }
  const lastK = k5[k5.length - 1]; m.lo = +lastK[3]; m.hi = +lastK[2]; m.at = Date.now(); m.ok = true; m.err = null;
}
async function live(m) {   // на живо: нови отворени позиции на текущата цена, изгаряне по пътя на цената
  if (m.busy || !m.ok) return; m.busy = true;
  try { const j = await bn(`/fapi/v1/openInterest?symbol=${m.sym}`), p = window.ams && window.ams.sym === m.sym ? window.ams.mark : null;
    if (p) { step(m, +j.openInterest, p, Math.min(m.lo, p), Math.max(m.hi, p), m.f); m.lo = m.hi = p; m.at = Date.now(); } }
  catch (e) { /* следващия път */ } finally { m.busy = false; }
}
setInterval(() => { for (const m of M.values()) if (Date.now() - m.last < 60e3) live(m); }, LIVE);
setInterval(() => { const p = window.ams && window.ams.mark, m = window.ams && M.get(window.ams.sym); if (m && p) { m.lo = Math.min(m.lo, p); m.hi = Math.max(m.hi, p); } }, 1000);   // пътя на цената между две проверки
window.amsLiqMap = {
  // { step, L: Map(цена -> $ лонгове, които ще изгорят там), S: същото за шортовете, at, err } или null, докато се смята
  get(sym) { let m = M.get(sym); if (!m) { m = mk(sym); M.set(sym, m); load(m).catch(e => { m.err = String(e.message || e); }); } m.last = Date.now(); return m.ok || m.err ? m : null; },
  _step: step, _mk: mk   // за теста
};
}
