// Работи ли „Технически анализ“ на BTC? Всяко нещо от индикатора срещу случаен вход, от момента, в който на живо вече се е знаело за него.
// Тест: цената стига 1 ATR в посоката на сигнала преди 1 ATR срещу (до 30 свещи), като в Quant → „Работят ли ICT зоните“.
// Предимство = долната граница на 99% интервала е над случайния вход И резултатът е над случайния и в двете половини от историята.
(function (root) {
  'use strict';
  const S = typeof module !== 'undefined' && module.exports ? require('../smc.js') : root.amsSMC;
  const wilson = (w, n) => { if (!n) return [0, 1]; const z = 2.576, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; };

  function run(B, label) {
    const r = S.smc(B), N = B.length, A = r.atr14, HZ = 30, half = B[Math.floor(N / 2)].t, rows = [];
    // The fair yardstick for every single case: what a random price would give from where candle j really closed (pe), plus BTC's own drift.
    // inBar: the entry is a limit order filled inside candle j (a touch); if that candle also reached the stop it is a loss.
    const res = (j, e, dir, at, inBar) => { if (!(at > 0) || j < 0 || j >= N - 1) return null; const up = e + at, dn = e - at;
      if (inBar && (dir > 0 ? B[j].l <= dn : B[j].h >= up)) return { w: false, pe: 0 };
      const c = B[j].c, pe = Math.max(0, Math.min(1, dir > 0 ? (c - dn) / (up - dn) : (up - c) / (up - dn)));
      for (let k = j + 1; k < Math.min(N, j + 1 + HZ); k++) { const x = B[k], hu = x.h >= up, hd = x.l <= dn; if (hu && hd) return null; if (hu) return { w: dir > 0, pe }; if (hd) return { w: dir < 0, pe }; } return null; };
    const touch = (from, dir, edge, until) => { for (let j = from; j < Math.min(N - 1, from + 120, until == null ? N : until); j++) if (dir > 0 ? B[j].l <= edge : B[j].h >= edge) return j; return -1; };
    const base = { 1: [], '-1': [] }; for (let i = 250; i < N - 1; i += 3) for (const d of [1, -1]) { const x = res(i, B[i].c, d, A[i]); if (x != null) base[d].push([B[i].t, x.w]); }
    const rate = a => a.filter(x => x[1]).length / a.length, b0 = { 1: rate(base[1]), '-1': rate(base[-1]) };
    const b1 = d => [rate(base[d].filter(x => x[0] < half)), rate(base[d].filter(x => x[0] >= half))];
    // expected = the random-walk chance of these very cases + BTC's drift in that direction (random entry minus 50%)
    const ex = (a, dir, dr) => a.length ? a.reduce((s, x) => s + (x[2] == null ? 0.5 : x[2]), 0) / a.length + dr : NaN;
    const row = (name, dir, arr, note) => { const n = arr.length, w = arr.filter(x => x[1]).length, [lo, hi] = wilson(w, n), p = n ? w / n : NaN,
        h1 = arr.filter(x => x[0] < half), h2 = arr.filter(x => x[0] >= half), [d1, d2] = b1(dir).map(v => v - 0.5), bb = ex(arr, dir, b0[dir] - 0.5), q1 = ex(h1, dir, d1), q2 = ex(h2, dir, d2), p1 = h1.length ? rate(h1) : NaN, p2 = h2.length ? rate(h2) : NaN;
      const v = n < 40 ? 'малко случаи' : lo > bb && p1 > q1 && p2 > q2 ? 'РАБОТИ' : hi < bb ? 'по-зле от случайно' : lo > bb ? 'само в едната половина' : 'няма предимство';
      rows.push({ tf: label, name, n, p: +(p * 100).toFixed(1), ci: [+(lo * 100).toFixed(1), +(hi * 100).toFixed(1)], base: +(bb * 100).toFixed(1), h1: +(p1 * 100).toFixed(1), h2: +(p2 * 100).toFixed(1), v, note: note || '' }); };
    const at = i => B[Math.max(0, Math.min(N - 1, i))].t;

    // 1. FVG (правилото на индикатора) и нашето правило от ICT таба, при първо връщане в зоната
    for (const d of [1, -1]) { const a = []; for (const z of r.fvg) if (z.dir === d && z.at > 250) { const j = touch(z.at + 1, d, d > 0 ? z.top : z.btm); const x = res(j, d > 0 ? z.top : z.btm, d, A[j], true); if (x != null) a.push([at(j), x.w, x.pe]); } row(`FVG ${d > 0 ? 'бича' : 'меча'} (индикатора)`, d, a); }
    for (const d of [1, -1]) { const a = []; for (let i = 250; i < N - 2; i++) { const P = B[i - 1], Q = B[i + 1], t = A[i + 1]; if (d > 0 ? !(Q.l > P.h && Q.l - P.h >= 0.2 * t) : !(Q.h < P.l && P.l - Q.h >= 0.2 * t)) continue; const e = d > 0 ? Q.l : Q.h, j = touch(i + 2, d, e), x = res(j, e, d, A[j], true); if (x != null) a.push([at(j), x.w, x.pe]); } row(`FVG ${d > 0 ? 'бича' : 'меча'} (нашето правило)`, d, a); }
    // 2. order blocks: голям (структура) и вътрешен, при първо връщане
    for (const [nm, L] of [['Order block голям', r.obs], ['Order block вътрешен', r.iobs]]) for (const d of [1, -1]) { const a = []; for (const z of L) if (z.dir === d && z.at > 250) { const e = d > 0 ? z.top : z.btm, j = touch(z.at + 1, d, e), x = res(j, e, d, A[j], true); if (x != null) a.push([at(j), x.w, x.pe]); } row(`${nm} ${d > 0 ? 'бичи' : 'мечи'}`, d, a); }
    // 3. BOS / CHoCH: на затварянето на пробива, в посоката му
    for (const ii of [false, true]) for (const k of ['BOS', 'CHoCH']) for (const d of [1, -1]) { const a = []; for (const e of r.events) if (e.int === ii && e.k === k && e.dir === d && e.at > 250) { const x = res(e.at, B[e.at].c, d, A[e.at]); if (x != null) a.push([at(e.at), x.w, x.pe]); } row(`${k} ${ii ? 'вътрешен' : 'голям'} ${d > 0 ? 'нагоре' : 'надолу'}`, d, a, 'продължава ли в посоката на пробива'); }
    // 4. Strong/Weak: кое ниво се взима първо - слабото, както твърди индикаторът? срещу случайно лутане (по-близкото се взима по-често)
    { let w = 0, n = 0, exp = 0, w1 = 0, n1 = 0, e1 = 0, w2 = 0, n2 = 0, e2 = 0;
      const seen = new Set(); for (let i = 250; i < N - 1; i++) { const tr = r.trend[i]; if (!tr) continue; const up = r.up[i], dn = r.dn[i], c = B[i].c; if (!(c < up && c > dn)) continue; const key = up + ':' + dn + ':' + tr; if (seen.has(key)) continue; seen.add(key);   // one case per state: the same levels counted every candle would fake certainty
        const weak = tr < 0 ? dn : up, strong = tr < 0 ? up : dn, dw = Math.abs(c - weak), ds = Math.abs(strong - c); let hit = null;
        for (let k = i + 1; k < Math.min(N, i + 400) && hit == null; k++) { const hw = tr < 0 ? B[k].l < weak : B[k].h > weak, hs = tr < 0 ? B[k].h > strong : B[k].l < strong; if (hw && hs) break; if (hw) hit = 1; else if (hs) hit = 0; }
        if (hit == null) continue; const pe = ds / (dw + ds); n++; w += hit; exp += pe; if (B[i].t < half) { n1++; w1 += hit; e1 += pe; } else { n2++; w2 += hit; e2 += pe; } }
      const [lo, hi] = wilson(w, n), E = exp / n; rows.push({ tf: label, name: 'Strong/Weak: слабото се взима първо', n, p: +(w / n * 100).toFixed(1), ci: [+(lo * 100).toFixed(1), +(hi * 100).toFixed(1)], base: +(E * 100).toFixed(1), h1: +(w1 / n1 * 100).toFixed(1), h2: +(w2 / n2 * 100).toFixed(1),
        v: lo > E && w1 / n1 > e1 / n1 && w2 / n2 > e2 / n2 ? 'РАБОТИ' : hi < E ? 'по-зле от случайно' : 'няма предимство', note: `случайно лутане: ${(e1 / n1 * 100).toFixed(1)}% / ${(e2 / n2 * 100).toFixed(1)}% по половини` }); }
    // 5. EQH/EQL: магнит ли са (взимат ли се по-често от обикновен връх на същото разстояние) и обръща ли се цената след взимането им
    { const piv = []; for (let i = 6; i < N - 1; i++) { const c = i - 3; let ph = true, pl = true; for (let k = c - 3; k <= i; k++) { if (k === c) continue; if (B[k].h >= B[c].h) ph = false; if (B[k].l <= B[c].l) pl = false; } if (ph) piv.push({ d: 1, y: B[c].h, at: i }); if (pl) piv.push({ d: -1, y: B[c].l, at: i }); }
      const bucket = (y, i) => Math.min(5, Math.floor(Math.abs(y - B[i].c) / A[i] * 2)), taken = (d, y, i) => { for (let k = i + 1; k < Math.min(N, i + 1 + HZ); k++) if (d > 0 ? B[k].h > y : B[k].l < y) return k; return -1; };
      for (const d of [1, -1]) { const all = Array.from({ length: 6 }, () => [0, 0]); for (const p of piv) if (p.d === d && p.at > 250 && A[p.at] > 0) { const b = bucket(p.y, p.at); all[b][0]++; if (taken(d, p.y, p.at) >= 0) all[b][1]++; }
        const a = [], rv = [], rvAll = []; let exp = 0;
        for (const e of r.eq) if ((e.k === 'EQH') === (d > 0) && e.at > 250 && A[e.at] > 0) { const b = bucket(e.y, e.at), k = taken(d, e.y, e.at); exp += all[b][0] ? all[b][1] / all[b][0] : 0; a.push([at(e.at), k >= 0]); if (k >= 0) { const x = res(k, e.y, -d, A[k], true); if (x != null) rv.push([at(k), x.w, x.pe]); } }
        for (const p of piv) if (p.d === d && p.at > 250) { const k = taken(d, p.y, p.at); if (k >= 0) { const x = res(k, p.y, -d, A[k], true); if (x != null) rvAll.push([at(k), x.w, x.pe]); } }
        const n = a.length, w = a.filter(x => x[1]).length, [lo, hi] = wilson(w, n), E = exp / n;
        rows.push({ tf: label, name: `${d > 0 ? 'EQH' : 'EQL'}: взима се (магнит)`, n, p: +(w / n * 100).toFixed(1), ci: [+(lo * 100).toFixed(1), +(hi * 100).toFixed(1)], base: +(E * 100).toFixed(1), h1: NaN, h2: NaN, v: n < 40 ? 'малко случаи' : lo > E ? 'РАБОТИ' : hi < E ? 'по-зле от обикновен връх' : 'няма предимство', note: 'срещу обикновен връх/дъно на същото разстояние' });
        row(`${d > 0 ? 'EQH' : 'EQL'}: обрат след взимането`, -d, rv, 'изметена ликвидност → обрат'); row(`обикновен ${d > 0 ? 'връх' : 'дъно'}: обрат след взимането`, -d, rvAll, 'за сравнение'); } }
    // 6. Premium / Discount: от зоната към средата
    for (const d of [1, -1]) { const a = [], seen = new Set(); for (let i = 250; i < N - 1; i++) { const up = r.up[i], dn = r.dn[i], c = B[i].c; if (!(up > dn)) continue; const key = r.upX[i] + ':' + r.dnX[i]; if (seen.has(key)) continue; if (d > 0 ? c <= 0.95 * dn + 0.05 * up : c >= 0.95 * up + 0.05 * dn) { seen.add(key); const x = res(i, c, d, A[i]); if (x != null) a.push([at(i), x.w, x.pe]); } } row(d > 0 ? 'Discount зона: нагоре' : 'Premium зона: надолу', d, a); }
    // 7. Предишен ден / седмица: първо докосване в периода → отскок
    for (const [nm, P] of [['ден', r.pd], ['седмица', r.pw], ['месец', r.pm]]) for (const d of [1, -1]) { const a = [], seen = new Set();
      for (let i = 250; i < N - 1; i++) { const p = P[i]; if (!p) continue; const key = p.x + ':' + d; if (seen.has(key)) continue; const lv = d > 0 ? p.l : p.h, pc = B[i - 1].c; if (d > 0 ? (B[i].l <= lv && pc > lv) : (B[i].h >= lv && pc < lv)) { seen.add(key); const x = res(i, lv, d, A[i], true); if (x != null) a.push([at(i), x.w, x.pe]); } }
      row(`Предишен ${nm}: ${d > 0 ? 'отскок от дъното' : 'отскок от върха'}`, d, a); }
    // 8. Седмичен VWAP: докосване отгоре → нагоре, отдолу → надолу
    for (const d of [1, -1]) { const a = []; for (let i = 250; i < N - 1; i++) { const v = r.vwap[i], pv = r.vwap[i - 1]; if (!(v > 0 && pv > 0)) continue; const pc = B[i - 1].c; if (d > 0 ? (pc > pv && B[i].l <= v) : (pc < pv && B[i].h >= v)) { const x = res(i, v, d, A[i], true); if (x != null) a.push([at(i), x.w, x.pe]); } } row(`Седмичен VWAP: ${d > 0 ? 'отскок отгоре' : 'отскок отдолу'}`, d, a); }
    return rows;
  }
  const api = { run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.amsSMCEdge = api;
})(typeof window !== 'undefined' ? window : globalThis);
