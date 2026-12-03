// AMS терминал - „Технически анализ“: логиката на Smart Money Concepts (LuxAlgo, лиценз CC BY-NC-SA 4.0, за лична употреба),
// пренесена свещ по свещ, както я смята TradingView, с поправени грешки:
// - всяко нещо помни свещта, на която е СТАНАЛО ЯСНО (conf), а не само къде се рисува: голям връх се потвърждава чак len свещи по-късно;
// - старите order block-ове също се изтриват, щом цената ги пробие (в оригинала се проверява само най-новият от всеки вид);
// - седмичният VWAP почва от първата свещ на седмицата (в оригинала от втората);
// - прагът за FVG е средното от последните 1000 свещи, а не от първата заредена (иначе зависи от това колко история е заредена).
// B: [{t,o,h,l,c,v}] по реда на времето. Връща всичко, което графиката рисува, и редовете по свещи за теста.
(function (root) {
  'use strict';
  const rma = (a, n) => { const o = new Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + a[i]) / n; } return o; };

  function smc(B, opt) {
    const o = Object.assign({ len: 50, ilen: 5, eqLen: 3, eqTh: 0.1, obLast: 5, fvgWin: 1000 }, opt || {}), N = B.length;
    const tr = B.map((x, i) => i ? Math.max(x.h - x.l, Math.abs(x.h - B[i - 1].c), Math.abs(x.l - B[i - 1].c)) : x.h - x.l);
    const atr = rma(tr, 200), atr14 = rma(tr, 14);
    const out = { N, atr14, events: [], swings: [], obs: [], iobs: [], eq: [], fvg: [], trend: new Int8Array(N), itrend: new Int8Array(N),
      up: new Float64Array(N), dn: new Float64Array(N), upX: new Int32Array(N), dnX: new Int32Array(N), topConf: new Int32Array(N).fill(-1), btmConf: new Int32Array(N).fill(-1) };
    // swings(len): a top is the bar len back that is higher than the len bars after it, tops and bottoms alternate
    const mkSw = len => { let os = 0; return i => { if (i < len) return [0, 0]; let up = -Infinity, lo = Infinity; for (let k = i - len + 1; k <= i; k++) { if (B[k].h > up) up = B[k].h; if (B[k].l < lo) lo = B[k].l; }
      const p = os; os = B[i - len].h > up ? 0 : B[i - len].l < lo ? 1 : os; return [os === 0 && p !== 0 ? B[i - len].h : 0, os === 1 && p !== 1 ? B[i - len].l : 0]; }; };
    const sw = mkSw(o.len), isw = mkSw(o.ilen);
    let trend = 0, itrend = 0, topY = 0, topX = 0, btmY = 0, btmX = 0, itopY = 0, itopX = 0, ibtmY = 0, ibtmX = 0, upT = B[0] ? B[0].h : 0, dnT = B[0] ? B[0].l : 0, upX = 0, dnX = 0;
    let topCross = true, btmCross = true, itopCross = true, ibtmCross = true, lastTopConf = -1, lastBtmConf = -1;
    let pTopY = 0, pBtmY = 0, pItopY = 0, pIbtmY = 0;   // the levels as they were at the end of the previous bar (for crossover)
    const ob = (useMax, loc, i) => { let mx = 0, mn = 1e15, idx = i - 1;   // the extreme calm candle of the leg that made the break
      for (let k = i - 1; k > loc; k--) { const x = B[k]; if (!(x.h - x.l < atr[k] * 2)) continue;
        if (useMax) { if (x.h >= mx) { mx = x.h; mn = x.l; idx = k; } } else if (x.l <= mn) { mn = x.l; mx = x.h; idx = k; } }
      return mx > 0 && mn < 1e15 ? { top: mx, btm: mn, x: idx, at: i, dir: useMax ? -1 : 1 } : null; };
    // equal highs/lows
    let eqTop = 0, eqTopX = 0, eqBtm = 0, eqBtmX = 0;
    // FVG threshold: twice the average body move of the middle candle, over the last fvgWin candles
    const dp = B.map(x => (x.c - x.o) / x.o * 100); let dpSum = 0;
    for (let i = 0; i < N; i++) {
      const x = B[i];
      const [top, btm] = sw(i), [itop, ibtm] = isw(i);
      if (top) { topCross = true; out.swings.push({ k: 'H', x: i - o.len, y: top, at: i, hh: top > topY }); topY = top; topX = i - o.len; upT = top; upX = i - o.len; lastTopConf = i; }
      if (itop) { itopCross = true; itopY = itop; itopX = i - o.ilen; }
      if (x.h >= upT) { upT = x.h; upX = i; }
      if (btm) { btmCross = true; out.swings.push({ k: 'L', x: i - o.len, y: btm, at: i, ll: btm < btmY }); btmY = btm; btmX = i - o.len; dnT = btm; dnX = i - o.len; lastBtmConf = i; }
      if (ibtm) { ibtmCross = true; ibtmY = ibtm; ibtmX = i - o.ilen; }
      if (x.l <= dnT) { dnT = x.l; dnX = i; }
      const pc = i ? B[i - 1].c : x.c;
      // bullish internal / swing structure
      if (i && x.c > itopY && pc <= pItopY && itopCross && topY !== itopY) { out.events.push({ k: itrend < 0 ? 'CHoCH' : 'BOS', int: true, dir: 1, x: itopX, y: itopY, at: i }); itopCross = false; itrend = 1; const z = ob(false, itopX, i); if (z) out.iobs.push(z); }
      if (i && x.c > topY && pc <= pTopY && topCross) { out.events.push({ k: trend < 0 ? 'CHoCH' : 'BOS', int: false, dir: 1, x: topX, y: topY, at: i }); const z = ob(false, topX, i); if (z) out.obs.push(z); topCross = false; trend = 1; }
      if (i && x.c < ibtmY && pc >= pIbtmY && ibtmCross && btmY !== ibtmY) { out.events.push({ k: itrend > 0 ? 'CHoCH' : 'BOS', int: true, dir: -1, x: ibtmX, y: ibtmY, at: i }); ibtmCross = false; itrend = -1; const z = ob(true, ibtmX, i); if (z) out.iobs.push(z); }
      if (i && x.c < btmY && pc >= pBtmY && btmCross) { out.events.push({ k: trend > 0 ? 'CHoCH' : 'BOS', int: false, dir: -1, x: btmX, y: btmY, at: i }); const z = ob(true, btmX, i); if (z) out.obs.push(z); btmCross = false; trend = -1; }
      pTopY = topY; pBtmY = btmY; pItopY = itopY; pIbtmY = ibtmY;
      // order blocks are gone once price closes through them
      for (const a of [out.obs, out.iobs]) for (const z of a) if (z.end == null && z.at < i && (z.dir === 1 ? x.c < z.btm : x.c > z.top)) z.end = i;
      // equal highs / lows: two pivots (eqLen each side) within 0.1 ATR(200)
      const c = i - o.eqLen;
      if (c >= o.eqLen && atr[i] > 0) {
        let ph = true, pl = true; for (let k = c - o.eqLen; k <= i; k++) { if (k === c) continue; if (B[k].h >= B[c].h) ph = false; if (B[k].l <= B[c].l) pl = false; }
        if (ph) { const mx = Math.max(B[c].h, eqTop), mn = Math.min(B[c].h, eqTop); if (eqTop && mx < mn + atr[i] * o.eqTh) out.eq.push({ k: 'EQH', x0: eqTopX, x: c, y: mx, y0: eqTop, y1: B[c].h, at: i }); eqTop = B[c].h; eqTopX = c; }
        if (pl) { const mx = Math.max(B[c].l, eqBtm), mn = Math.min(B[c].l, eqBtm); if (eqBtm && mn > mx - atr[i] * o.eqTh) out.eq.push({ k: 'EQL', x0: eqBtmX, x: c, y: mn, y0: eqBtm, y1: B[c].l, at: i }); eqBtm = B[c].l; eqBtmX = c; }
      }
      // fair value gaps (chart timeframe)
      if (i >= 2) { dpSum += Math.abs(dp[i - 1]); if (i - 1 - o.fvgWin >= 0) dpSum -= Math.abs(dp[i - 1 - o.fvgWin]);
        const th = dpSum / Math.min(i, o.fvgWin) * 2, A = B[i - 2], M = B[i - 1];
        if (x.l > A.h && M.c > A.h && dp[i - 1] > th) out.fvg.push({ dir: 1, x: i - 1, top: x.l, btm: A.h, at: i });
        if (x.h < A.l && M.c < A.l && -dp[i - 1] > th) out.fvg.push({ dir: -1, x: i - 1, top: A.l, btm: x.h, at: i }); }
      for (const z of out.fvg) if (z.end == null && z.at < i && (z.dir === 1 ? x.l < z.btm : x.h > z.top)) z.end = i;
      out.trend[i] = trend; out.itrend[i] = itrend; out.up[i] = upT; out.dn[i] = dnT; out.upX[i] = upX; out.dnX[i] = dnX; out.topConf[i] = lastTopConf; out.btmConf[i] = lastBtmConf;
    }
    // weekly VWAP, from the first candle of the week (Monday 00:00 UTC)
    const wk = t => Math.floor((t / 864e5 + 3) / 7); let sv = 0, s = 0, w0 = null; out.vwap = B.map(x => { const w = wk(x.t); if (w !== w0) { w0 = w; sv = 0; s = 0; } const v = x.v || 0; sv += (x.h + x.l + x.c) / 3 * v; s += v; return s > 0 ? sv / s : NaN; });
    // previous day / week / month high and low, known from the first candle of the new period
    const prev = key => { const r = new Array(N).fill(null); let cur = null, ph = null, k0 = null; for (let i = 0; i < N; i++) { const k = key(B[i].t); if (k !== k0) { if (cur) ph = cur; cur = { h: B[i].h, l: B[i].l, x: i }; k0 = k; } else { cur.h = Math.max(cur.h, B[i].h); cur.l = Math.min(cur.l, B[i].l); } r[i] = ph; } return r; };
    out.pd = prev(t => Math.floor(t / 864e5)); out.pw = prev(wk); out.pm = prev(t => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); });
    return out;
  }
  // what is on the chart at the last candle: only what is known by now
  function now(r, B) {
    const n = r.N - 1, up = r.up[n], dn = r.dn[n], tr = r.trend[n];
    return { trend: tr, high: { y: up, x: r.upX[n], strong: tr < 0 }, low: { y: dn, x: r.dnX[n], strong: tr > 0 },
      pd: { top: up, eqTop: 0.525 * up + 0.475 * dn, eqBot: 0.525 * dn + 0.475 * up, bot: dn, prem: 0.95 * up + 0.05 * dn, disc: 0.95 * dn + 0.05 * up },
      iobs: r.iobs.filter(z => z.end == null).slice(-o5), obs: r.obs.filter(z => z.end == null).slice(-o5), fvg: r.fvg.filter(z => z.end == null), last: B[n] };
  }
  const o5 = 5;
  const api = { smc, now, rma };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.amsSMC = api;
})(typeof window !== 'undefined' ? window : globalThis);
