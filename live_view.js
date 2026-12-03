// AMS терминал - "Снопове на живо": топлинна карта на книгата с ордери, footprint на свещите, делта и ликвидациите.
// Данните идват от твоя сървър (/live), който ги записва непрекъснато от Binance.
{
const $ = id => document.getElementById(id);
const fmt = (n, d = 0) => n == null || !isFinite(n) ? '–' : Number(n).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
const hm = t => new Date(t).toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit' });
const usd = x => x >= 1e6 ? fmt(x / 1e6, 1) + ' млн $' : fmt(x / 1e3, 0) + ' хил. $';
const qf = q => q >= 100 ? fmt(q, 0) : q >= 10 ? fmt(q, 1) : fmt(q, 2);
const host = $('live'), cv = document.createElement('canvas'), g = cv.getContext('2d');
cv.setAttribute('aria-label', 'Снопове на живо: топлинна карта на ордерите, footprint и ликвидации'); cv.setAttribute('role', 'img'); host.appendChild(cv);

// ---------- data from the local server ----------
const D = { ev: [], evKey: new Set(), pull: null, heat: new Map(), candles: new Map(), liq: [], liqKey: new Set(), book: { b: [], a: [] }, status: null, step: 10, since: 0, ok: null };
let dirty = true;
const LOCAL = /localhost|127\.0\.0\.1/.test(location.hostname);
let REC = null;   // on the website the recorder runs right here in the browser, from the moment you open "Книга на живо"
function ensureRec() { if (REC || LOCAL || !window.AMSLive) return; REC = AMSLive.createRecorder(); REC.t0 = Date.now(); AMSLive.start(REC, () => {}, { light: true }); }
async function pull() {
  try {
    let s;
    const base = LOCAL ? '' : !D.cloudFail && window.AMS_CLOUD ? window.AMS_CLOUD : null;   // the website reads the 24/7 cloud recorder
    if (base != null) {
      try { const r = await fetch(base + '/live?since=' + D.since, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); s = await r.json(); D.cloud = !LOCAL; }
      catch (e) { if (LOCAL) throw e; D.cloudFail = true; D.since = 0; ensureRec(); return; }   // cloud asleep or down: record here in the browser
    } else { if (!REC) return; s = JSON.parse(JSON.stringify(REC.snapshot(Date.now() - REC.t0 < 20e3 ? 0 : D.since))); /* first 20 s: everything, so the 6 h of 1m candles fetched at start come in */ }
    for (const c of s.heat) D.heat.set(c.t, { b: new Map(c.b), a: new Map(c.a) });
    for (const c of s.candles) D.candles.set(c.t, { ...c, fp: new Map(c.fp.map(([k, b, x]) => [k, [b, x]])) });
    for (const x of s.liq) { const k = x.t + ':' + x.p + ':' + x.q; if (!D.liqKey.has(k)) { D.liqKey.add(k); D.liq.push(x); } }
    const fresh = [];
    for (const e of s.ev || []) { const k = e.t + ':' + e.type + ':' + e.side + ':' + e.p; if (!D.evKey.has(k)) { D.evKey.add(k); D.ev.push(e); fresh.push(e); } }
    if (D.ok && fresh.some(e => e.type === 'rej')) beep();   // only for events that arrive while you watch, not the history
    D.ev = D.ev.filter(e => e.t >= s.now - 24 * 3600e3); D.pull = s.pull || null; renderEvents();
    const cut = s.now - 6 * 3600e3;
    for (const t of D.heat.keys()) if (t < cut) D.heat.delete(t);
    for (const t of D.candles.keys()) if (t < cut) D.candles.delete(t);
    if (D.liq.length > 5000) D.liq = D.liq.slice(-5000);
    D.book = s.book; D.status = s.status; D.step = s.step; D.since = s.now; D.ok = true; dirty = true; draw();
    if (window.amsSetLines && Date.now() - (D.linesAt || 0) > 10e3) { D.linesAt = Date.now(); window.amsSetLines(); }
  } catch (e) { D.ok = false; draw(); }
}

// ---------- view state ----------
const ON = (() => { try { return Object.assign({ heat: true, fp: true, liq: true, book: true, ev: true }, JSON.parse(localStorage.getItem('ams_live') || '{}')); } catch { return { heat: true, fp: true, liq: true, book: true, ev: true }; } })();
const V = { tf: +(localStorage.getItem('ams_tf') || 1), barW: 12, off: 0, pz: 1, mouse: null, drag: null };
let bars = [], heatAgg = new Map(), qRef = 1;

function aggregate() {   // minute data -> bars of the chosen timeframe (candles summed, order book averaged)
  const ms = V.tf * 60e3, C = new Map(), H = new Map();
  for (const c of [...D.candles.values()].sort((a, b) => a.t - b.t)) {
    const t = Math.floor(c.t / ms) * ms; let x = C.get(t);
    if (!x) { x = { t, o: c.o, h: c.h, l: c.l, c: c.c, v: 0, fp: new Map(), hasFp: false }; C.set(t, x); }
    x.h = Math.max(x.h, c.h); x.l = Math.min(x.l, c.l); x.c = c.c; x.v += c.v;
    for (const [k, f] of c.fp) { const y = x.fp.get(k) || [0, 0]; y[0] += f[0]; y[1] += f[1]; x.fp.set(k, y); x.hasFp = true; }
  }
  for (const [t0, col] of D.heat) {
    const t = Math.floor(t0 / ms) * ms; let x = H.get(t);
    if (!x) { x = { n: 0, b: new Map(), a: new Map() }; H.set(t, x); }
    x.n++; for (const [k, q] of col.b) x.b.set(k, (x.b.get(k) || 0) + q); for (const [k, q] of col.a) x.a.set(k, (x.a.get(k) || 0) + q);
  }
  for (const x of H.values()) { for (const m of [x.b, x.a]) for (const [k, q] of m) m.set(k, q / x.n); }
  bars = [...C.values()].sort((a, b) => a.t - b.t);
  for (const b of bars) { let buy = 0, sell = 0, poc = null, pv = -1; for (const [k, f] of b.fp) { buy += f[0]; sell += f[1]; if (f[0] + f[1] > pv) { pv = f[0] + f[1]; poc = k; } } b.buy = buy; b.sell = sell; b.poc = poc; }
  heatAgg = H; dirty = false;
}

// colour scale for the order book, built from the theme: background -> ember -> the accent -> hottest (stronger = more BTC waiting)
let LUT = [];
function mkLUT() {
  const hx = n => amsA(n, 1).match(/\d+/g).slice(0, 3).map(Number), mx = (a, b, f) => a.map((v, k) => v + (b[k] - v) * f), B = hx('bg'), A = hx('acc'), A2 = hx('acc2'), I = hx('ink'), light = amsC('w') !== '255,255,255';
  const st = [[0, B], [0.3, mx(B, A, .22)], [0.55, mx(B, A, .48)], [0.75, mx(B, A, .92)], [0.9, light ? mx(A, I, .45) : mx(A, A2, .6)], [1, light ? I : mx(A2, [255, 255, 255], .7)]];
  LUT = Array.from({ length: 256 }, (_, i) => { const x = i / 255; let j = 0; while (j < st.length - 2 && x > st[j + 1][0]) j++;
    const [x0, c0] = st[j], [x1, c1] = st[j + 1], f = (x - x0) / (x1 - x0); return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * f)).join(',')})`; });
}
mkLUT(); addEventListener('ams-theme', () => { mkLUT(); draw(); });

// ---------- drawing ----------
let raf = 0; function draw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }
function paint() {
  if (host.hidden) return;
  if (dirty) aggregate();
  const W = host.clientWidth, H = host.clientHeight, dpr = devicePixelRatio || 1;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const AX = 70, AB = 22, BOOK = ON.book && W > 560 ? 120 : 0, DH = ON.fp ? 46 : 0, top = 10;
  const R = W - AX - BOOK, plotB = H - AB - DH, n = bars.length;
  g.font = '11px JetBrains Mono, Consolas, monospace'; g.textBaseline = 'middle';
  if (!n) {
    g.fillStyle = amsC('mute'); g.textAlign = 'center';
    g.fillText(D.ok === false ? (/localhost|127\.0\.0\.1/.test(location.hostname) ? 'Няма връзка със сървъра на терминала. Пусни START_TERMINAL.bat.' : 'Книгата на живо върви само в терминала на компютъра (START_TERMINAL.bat).') : 'Събирам данни от Binance…', W / 2, H / 2);
    return;
  }
  const bw = V.barW, xAt = i => R - 14 - (n - 1 - i - V.off + 0.5) * bw;   // centre of bar i
  let i0 = n - 1, i1 = 0;
  for (let i = 0; i < n; i++) { const x = xAt(i); if (x > -bw && x < R + bw) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); } }
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i <= i1; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
  const last = bars[n - 1].c, mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2 * 1.35, last * 0.0025) * V.pz;
  const pHi = mid + half, pLo = mid - half, Y = p => top + (pHi - p) / (pHi - pLo) * (plotB - top);
  const step = D.step, px1 = (plotB - top) / (pHi - pLo) * step;   // pixels per $10 bucket
  g.save(); g.beginPath(); g.rect(0, top, R, plotB - top); g.clip();

  // order book heatmap
  if (ON.heat) {
    const qs = [];
    for (let i = i0; i <= i1; i++) { const c = heatAgg.get(bars[i].t); if (!c) continue; for (const m of [c.b, c.a]) for (const [k, q] of m) if (k >= pLo && k <= pHi) qs.push(q); }
    qs.sort((a, b) => a - b);
    const qMed = qs.length ? qs[Math.floor(qs.length * 0.5)] || 0.1 : 1; qRef = qs.length ? qs[Math.floor(qs.length * 0.995)] || 1 : 1;
    const den = Math.log1p(Math.max(qRef / qMed, 1.5)), dim = ON.fp && bw >= 64 ? 0.55 : 1;
    // the typical level stays dark ember; only what stands out from the median glows, the biggest walls burn white
    var lvl = q => Math.min(255, Math.round(255 * dim * (q <= qMed ? 0.28 * q / qMed : 0.28 + 0.72 * Math.min(1, (q - qMed) / Math.max(1e-9, qRef - qMed)))));
    for (let i = i0; i <= i1; i++) {
      const c = heatAgg.get(bars[i].t); if (!c) continue; const x = xAt(i) - bw / 2;
      for (const m of [c.b, c.a]) for (const [k, q] of m) {
        if (k < pLo - step || k > pHi + step) continue;
        g.fillStyle = LUT[lvl(q)];
        g.fillRect(x, Y(k + step / 2), bw + 0.6, Math.max(1, px1));
      }
    }
  }
  // grid
  const pStep = niceStep((pHi - pLo) / Math.max(3, (plotB - top) / 56));
  g.strokeStyle = amsA('w', .05); g.lineWidth = 1;
  for (let p = Math.ceil(pLo / pStep) * pStep; p <= pHi; p += pStep) { g.beginPath(); g.moveTo(0, Math.round(Y(p)) + 0.5); g.lineTo(R, Math.round(Y(p)) + 0.5); g.stroke(); }

  // candles / footprint
  const showCells = ON.fp && bw >= 64;
  for (let i = i0; i <= i1; i++) {
    const b = bars[i], x = xAt(i), up = b.c >= b.o, col = up ? '#0ecb81' : '#f6465d';
    if (showCells && b.hasFp) {
      const gsz = Math.max(1, Math.ceil(14 / Math.max(0.01, px1))), rs = step * gsz, rows = new Map();
      for (const [k, f] of b.fp) { const r = Math.floor(k / rs) * rs; const y = rows.get(r) || [0, 0]; y[0] += f[0]; y[1] += f[1]; rows.set(r, y); }
      let mx = 0, poc = null; for (const [r, f] of rows) { mx = Math.max(mx, f[0], f[1]); if (!poc || f[0] + f[1] > rows.get(poc)[0] + rows.get(poc)[1]) poc = r; }
      const w = bw * 0.44;
      g.font = `${bw >= 96 ? 11 : 10}px JetBrains Mono, Consolas, monospace`;
      for (const [r, f] of rows) {
        const y0 = Y(r + rs), h = Math.max(1, Y(r) - y0);
        g.fillStyle = amsA('bg', .82); g.fillRect(x - w, y0, 2 * w, h);
        g.fillStyle = `rgba(246,70,93,${(0.12 + 0.6 * f[1] / mx).toFixed(3)})`; g.fillRect(x - w, y0, w - 1, h - 1);
        g.fillStyle = `rgba(14,203,129,${(0.12 + 0.6 * f[0] / mx).toFixed(3)})`; g.fillRect(x + 1, y0, w - 1, h - 1);
        if (h >= 11) { g.fillStyle = amsC('ink'); g.textAlign = 'right'; g.fillText(qf(f[1]), x - 4, y0 + h / 2); g.textAlign = 'left'; g.fillText(qf(f[0]), x + 4, y0 + h / 2); }
        if (r === poc) { g.strokeStyle = amsC('acc'); g.lineWidth = 1.5; g.strokeRect(x - w + 0.5, y0 + 0.5, 2 * w - 1, h - 1); }
      }
      g.fillStyle = col; g.fillRect(x - w - 5, Y(Math.max(b.o, b.c)), 3, Math.max(1, Math.abs(Y(b.o) - Y(b.c))));
      g.fillRect(x - w - 4, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h)));
    } else {
      const bodyW = Math.max(1, Math.min(bw * 0.62, 14));
      g.fillStyle = col; g.fillRect(Math.round(x) - 0.5, Y(b.h), 1, Math.max(1, Y(b.l) - Y(b.h)));
      const y0 = Y(Math.max(b.o, b.c)), h = Math.max(1, Math.abs(Y(b.o) - Y(b.c)));
      if (ON.heat) { g.fillStyle = amsC('bg'); g.fillRect(x - bodyW / 2 - 1, y0 - 1, bodyW + 2, h + 2); g.fillStyle = col; }
      g.fillRect(x - bodyW / 2, y0, bodyW, h);
      if (ON.fp && b.poc != null && bw >= 6) { g.fillStyle = amsC('acc'); g.fillRect(x - bodyW / 2 - 2, Y(b.poc), bodyW + 4, 1.5); }
    }
  }

  // liquidations: red = longs closed by force, green = shorts closed by force. Close ones in a candle are added into one bubble
  // and the $ amount is written in it (or next to it). Zones = the prices where most was liquidated in the whole record.
  if (ON.liq) {
    const ms = V.tf * 60e3, idx = new Map(), tA = bars[i0].t, tB = bars[i1].t + ms, kf = v => v >= 1e6 ? fmt(v / 1e6, v >= 1e7 ? 0 : 1) + 'М' : v >= 1e3 ? fmt(v / 1e3, 0) + 'к' : '<1к';
    for (let i = i0; i <= i1; i++) idx.set(bars[i].t, i);
    const zl = [];
    { // zones
      const zb = Math.max(step, Math.round(last * 0.001 / step) * step), bins = { long: new Map(), short: new Map() };
      for (const L of D.liq) { const k = Math.floor(L.p / zb), o = bins[L.side].get(k) || { v: 0, n: 0 }; o.v += L.p * L.q; o.n++; bins[L.side].set(k, o); }
      g.font = '600 10.5px JetBrains Mono, Consolas, monospace'; g.textAlign = 'left';
      for (const side of ['long', 'short']) {
        const B = bins[side], mx = Math.max(0, ...[...B.values()].map(o => o.v)), th = Math.max(150e3, mx * 0.3), Z = [];
        for (const k of [...B.keys()].sort((x, y) => x - y)) { const o = B.get(k); if (o.v < th) continue; const z = Z[Z.length - 1]; if (z && k - z.k1 <= 1) { z.k1 = k; z.v += o.v; z.n += o.n; } else Z.push({ k0: k, k1: k, v: o.v, n: o.n }); }
        const red = side === 'long', col = red ? '246,70,93' : '14,203,129';
        for (const z of Z.sort((x, y) => y.v - x.v).slice(0, 3)) {
          const y0 = Y((z.k1 + 1) * zb), y1 = Y(z.k0 * zb); if (y1 < top || y0 > plotB) continue;
          g.fillStyle = `rgba(${col},.09)`; g.fillRect(0, y0, R, Math.max(4, y1 - y0));
          g.strokeStyle = `rgba(${col},.55)`; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(R, y0 + 0.5); g.moveTo(0, Math.max(y0 + 4, y1) - 0.5); g.lineTo(R, Math.max(y0 + 4, y1) - 0.5); g.stroke(); g.setLineDash([]);
          const t = `зона: ликвидирани ${red ? 'лонгове' : 'шортове'} ${usd(z.v)} · ${z.n} бр.`, w = g.measureText(t).width + 10, ty = Math.max(top + 9, Math.min(plotB - 9, y0 - 9));
          zl.push({ t, w, ty, col });
        }
      }
    }
    const grp = new Map(), band = Math.max(step, (pHi - pLo) / (plotB - top) * 14);   // about 14 px of price
    for (const L of D.liq) {
      if (L.t < tA || L.t >= tB) continue;
      const bt = Math.floor(L.t / ms) * ms, j = idx.get(bt); if (j == null) continue;
      const k = bt + '|' + L.side + '|' + Math.round(L.p / band), v = L.p * L.q, o = grp.get(k);
      if (o) { o.v += v; o.pv += L.p * v; o.tv += (L.t % ms) * v; } else grp.set(k, { j, side: L.side, v, pv: L.p * v, tv: (L.t % ms) * v });
    }
    const bub = [...grp.values()].map(o => ({ x: xAt(o.j) - bw / 2 + (o.tv / o.v / ms) * bw, y: Y(o.pv / o.v), r: Math.min(32, 3 + Math.sqrt(o.v) / 80), v: o.v, red: o.side === 'long' })).sort((p, q) => p.v - q.v);
    for (const b of bub) {   // small first, the big ones on top
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fillStyle = b.red ? 'rgba(246,70,93,.45)' : 'rgba(14,203,129,.45)'; g.fill();
      g.lineWidth = 1; g.strokeStyle = b.red ? '#f6465d' : '#0ecb81'; g.stroke();
    }
    g.textAlign = 'center'; const used = []; let out = 0;
    for (const b of bub.reverse()) {   // amounts: the biggest first; inside the bubble when it fits, otherwise next to it
      const s = kf(b.v); g.font = '600 9.5px JetBrains Mono, Consolas, monospace'; const wi = g.measureText(s).width;
      const hit = (x, y, w) => used.some(u => Math.abs(u.x - x) < (u.w + w) / 2 && Math.abs(u.y - y) < 12);
      if (wi + 5 <= b.r * 2) { if (!hit(b.x, b.y, wi + 4)) { g.fillStyle = amsC('ink'); g.fillText(s, b.x, b.y + 0.5); used.push({ x: b.x, y: b.y, w: wi + 4 }); } continue; }
      if (b.v < 20e3 || out >= 60) continue;
      const w = wi + 6, x = b.x + b.r + 3 + w / 2, y = b.y;
      if (hit(x, y, w)) continue; used.push({ x, y, w }); out++;
      g.fillStyle = amsA('bg', .78); g.fillRect(x - w / 2, y - 7, w, 14); g.fillStyle = b.red ? amsC('dn2') : amsC('up2'); g.fillText(s, x, y + 0.5);
    }
    g.font = '600 10.5px JetBrains Mono, Consolas, monospace'; g.textAlign = 'left';
    for (const z of zl) { g.fillStyle = amsA('bg', .85); g.fillRect(6, z.ty - 8, z.w, 16); g.fillStyle = `rgb(${z.col})`; g.fillText(z.t, 11, z.ty + 0.5); }
  }
  // order-flow events on the map: ◆ rejection, □ absorption (pulled orders only in the log)
  {
    const ms = V.tf * 60e3, idx = new Map(); for (let i = i0; i <= i1; i++) idx.set(bars[i].t, i);
    g.font = '10px JetBrains Mono, Consolas, monospace'; g.textAlign = 'left'; const usedE = [];
    const free = (x, y, w) => { if (usedE.some(u => x < u.x + u.w && u.x < x + w && Math.abs(u.y - y) < 14)) return false; usedE.push({ x, y, w }); return true; };   // labels never sit on top of each other
    // only the strongest events in view: the biggest per candle and type, then the top 12 overall; labels on the top 6
    const best = new Map();
    for (const e of D.ev) { if (e.type === 'pull' || !ON.ev) continue; const j = idx.get(Math.floor(e.t / ms) * ms); if (j == null) continue; const y = Y(e.p); if (y < top || y > plotB) continue;
      const key = j + e.type, o = best.get(key); if (!o || e.q > o.q) best.set(key, e); }
    const shown = [...best.values()].sort((a, b) => b.q - a.q).slice(0, 12), labeled = new Set(shown.slice(0, 6));
    for (const e of shown) {
      const j = idx.get(Math.floor(e.t / ms) * ms); if (j == null) continue;
      const x = xAt(j) - bw / 2 + ((e.t % ms) / ms) * bw, y = Y(e.p); if (y < top || y > plotB) continue;
      g.lineWidth = 1.5;
      if (e.type === 'rej') { g.fillStyle = amsC('acc'); g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.fill(); g.strokeStyle = amsC('bg'); g.stroke();
        const s = `отблъсна ${qf(e.q)}`; if (!labeled.has(e) || !free(x + 8, y, g.measureText(s).width + 6)) continue; g.fillStyle = amsA('bg', .8); g.fillRect(x + 8, y - 7, g.measureText(s).width + 6, 14); g.fillStyle = amsC('acc2'); g.fillText(s, x + 11, y); }
      else if (e.type === 'pull') continue;   // pulled orders: not drawn, the missing heat already shows them
      else { g.strokeStyle = '#4c8dff'; g.strokeRect(x - 4.5, y - 4.5, 9, 9); g.fillStyle = 'rgba(76,141,255,.35)'; g.fillRect(x - 4.5, y - 4.5, 9, 9); }
    }
  }
  // last price line
  const yl = Y(last); g.setLineDash([4, 4]); g.strokeStyle = amsA('ink', .55); g.beginPath(); g.moveTo(0, yl); g.lineTo(R, yl); g.stroke(); g.setLineDash([]);
  g.restore();

  // delta strip (aggressive buyers minus sellers per bar)
  if (DH) {
    const yb = plotB + 4, hh = DH - 8, mid0 = yb + hh / 2; let mx = 0;
    for (let i = i0; i <= i1; i++) mx = Math.max(mx, Math.abs(bars[i].buy - bars[i].sell));
    g.fillStyle = amsA('w', .04); g.fillRect(0, yb, R, hh);
    for (let i = i0; i <= i1; i++) { const b = bars[i]; if (!b.hasFp || !mx) continue; const d = b.buy - b.sell, h = d / mx * hh / 2;
      g.fillStyle = d >= 0 ? '#0ecb81' : '#f6465d'; g.fillRect(xAt(i) - Math.max(1, bw * 0.3), h >= 0 ? mid0 - h : mid0, Math.max(1, bw * 0.6), Math.max(1, Math.abs(h))); }
    g.font = '10px JetBrains Mono, Consolas, monospace'; g.textAlign = 'left'; const lt = 'делта: купувачи − продавачи'; g.fillStyle = amsA('bg', .8); g.fillRect(2, yb + 1, g.measureText(lt).width + 8, 13); g.fillStyle = amsC('mute'); g.fillText(lt, 6, yb + 8);
  }

  // current order book, as a wall on the right
  if (BOOK) {
    const x0 = R + 1, rows = [...D.book.b.map(([k, q]) => [k, q, 'b']), ...D.book.a.map(([k, q]) => [k, q, 'a'])].filter(r => r[0] >= pLo && r[0] <= pHi);
    const mx = Math.max(1e-9, ...rows.map(r => r[1]));
    g.fillStyle = amsC('s1'); g.fillRect(x0, top, BOOK - 1, plotB - top);
    g.strokeStyle = amsC('line'); g.beginPath(); g.moveTo(x0 + 0.5, top); g.lineTo(x0 + 0.5, plotB); g.stroke();
    for (const [k, q, s] of rows) { const w = (BOOK - 10) * Math.sqrt(q / mx); g.fillStyle = s === 'b' ? 'rgba(14,203,129,.75)' : 'rgba(246,70,93,.75)'; g.fillRect(x0 + 4, Y(k + step / 2), w, Math.max(1, px1 - 0.5)); }
    g.font = '10px JetBrains Mono, Consolas, monospace'; g.textAlign = 'right';
    for (const [k, q] of rows.sort((a, b) => b[1] - a[1]).slice(0, 4)) { g.fillStyle = amsC('ink'); g.fillText(qf(q) + ' BTC', x0 + BOOK - 4, Y(k) - 6); }
    g.fillStyle = amsC('mute'); g.textAlign = 'left'; g.fillText('книга сега', x0 + 6, top + 8);
  }
  // price axis
  g.fillStyle = amsC('bg'); g.fillRect(W - AX, 0, AX, H); g.strokeStyle = amsC('line'); g.beginPath(); g.moveTo(W - AX + 0.5, 0); g.lineTo(W - AX + 0.5, H - AB); g.stroke();
  g.fillStyle = amsC('mute'); g.textAlign = 'left'; g.font = '11px JetBrains Mono, Consolas, monospace';
  for (let p = Math.ceil(pLo / pStep) * pStep; p <= pHi; p += pStep) if (Y(p) > top + 6 && Y(p) < plotB - 6) g.fillText(fmt(p), W - AX + 6, Y(p));
  const up = last >= bars[n - 1].o; g.fillStyle = up ? '#0ecb81' : '#f6465d'; g.fillRect(W - AX + 1, yl - 9, AX - 1, 18); g.fillStyle = amsC('bg'); g.fillText(fmt(last, 1), W - AX + 5, yl);
  // time axis
  g.fillStyle = amsC('mute'); g.textAlign = 'center';
  const every = Math.max(1, Math.ceil(80 / bw));
  for (let i = i0; i <= i1; i++) if (Math.floor(bars[i].t / (V.tf * 60e3)) % every === 0) { const x = xAt(i); if (x > 20 && x < R - 20) g.fillText(hm(bars[i].t), x, H - AB / 2); }

  // crosshair + what is at that price
  const M = V.mouse;
  if (M && M.x < R && M.y > top && M.y < plotB && !V.drag) {
    g.strokeStyle = amsA('acc', .6); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(M.x, top); g.lineTo(M.x, plotB); g.moveTo(0, M.y); g.lineTo(R, M.y); g.stroke(); g.setLineDash([]);
    const p = pHi - (M.y - top) / (plotB - top) * (pHi - pLo), k = Math.round(p / step) * step;
    let i = Math.round(n - 1 - V.off + 0.5 - (R - 14 - M.x) / bw); i = Math.max(0, Math.min(n - 1, i));
    const b = bars[i], c = heatAgg.get(b.t), qb = c ? (c.b.get(k) || 0) : 0, qa = c ? (c.a.get(k) || 0) : 0;
    let buy = 0, sell = 0; for (const [kk, f] of b.fp) if (Math.abs(kk - k) <= step / 2) { buy += f[0]; sell += f[1]; }
    const lines = [`${hm(b.t)} · ${fmt(p)} $`, qb + qa > 0 ? `в книгата: ${qf(qb + qa)} BTC (${qb >= qa ? 'купувачи' : 'продавачи'})` : 'в книгата: празно', b.hasFp ? `сделки тук: купени ${qf(buy)} · продадени ${qf(sell)}` : 'сделки: преди записа', `свещ: делта ${b.buy - b.sell >= 0 ? '+' : ''}${qf(b.buy - b.sell)} BTC`];
    const near = D.liq.filter(L => Math.abs(Y(L.p) - M.y) < 10 && Math.abs(L.t - b.t - V.tf * 30e3) < V.tf * 60e3);
    if (near.length) { const sum = sd => near.filter(L => L.side === sd).reduce((a, L) => a + L.p * L.q, 0), l = sum('long'), sh = sum('short'); if (l) lines.push(`ликвидирани лонгове: ${usd(l)}`); if (sh) lines.push(`ликвидирани шортове: ${usd(sh)}`); }
    for (const e of D.ev.filter(e => Math.abs(Y(e.p) - M.y) < 9 && Math.floor(e.t / (V.tf * 60e3)) * V.tf * 60e3 === b.t).slice(-2)) lines.push(evText(e));
    g.font = '11px JetBrains Mono, Consolas, monospace'; const tw = Math.max(...lines.map(l => g.measureText(l).width)) + 18, th = lines.length * 16 + 10;
    let tx = M.x + 14, ty = M.y + 14; if (tx + tw > R) tx = M.x - tw - 14; if (ty + th > plotB) ty = M.y - th - 14;
    g.fillStyle = amsA('panel', .94); g.fillRect(tx, ty, tw, th); g.strokeStyle = amsA('acc', .6); g.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
    g.textAlign = 'left'; lines.forEach((l, j) => { g.fillStyle = j ? amsC('body') : amsC('acc2'); g.fillText(l, tx + 9, ty + 13 + j * 16); });
    g.fillStyle = amsC('acc'); g.fillRect(W - AX + 1, M.y - 9, AX - 1, 18); g.fillStyle = amsC('bg'); g.fillText(fmt(p), W - AX + 5, M.y);
  }
  status();
}
function niceStep(x) { const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; }

const EVN = { rej: 'ОТБЛЪСКВАНЕ', pull: 'ИЗТЕГЛЕН', abs: 'ПОГЛЪЩАНЕ' };
function evText(e) {
  const who = e.side === 'bid' ? 'купувачи' : 'продавачи';
  if (e.type === 'rej') return `стена ${qf(e.q)} BTC ${who} на ${fmt(e.p)} удържа; цената се върна с ${fmt(e.away)} $`;
  if (e.type === 'pull') return `${qf(e.q)} BTC ${who} на ${fmt(e.p)} изчезнаха, без да са търгувани`;
  return `${qf(e.q)} BTC ${e.side === 'bid' ? 'продажби' : 'покупки'} в стената ${who} на ${fmt(e.p)} и тя удържа`;
}
function renderEvents() {
  const el = $('evlog'); if (!el) return;
  const list = D.ev.slice(-40).reverse();
  el.innerHTML = list.length ? list.map(e => `<div class="ev ${e.type}"><span class="t">${hm(e.t)}</span><b class="${e.side === 'bid' ? 'L' : 'S'}">${EVN[e.type]}</b><span>${evText(e)}</span></div>`).join('')
    : '<p class="note">Още няма събития. Появяват се, когато голяма стена в книгата отблъсне цената, изчезне, без да е търгувана, или погълне агресивни сделки.</p>';
  const hr = D.ev.filter(e => e.t >= (D.since || Date.now()) - 3600e3);
  $('evsub').textContent = `за последния час: ${hr.filter(e => e.type === 'rej').length} отблъсквания · ${hr.filter(e => e.type === 'pull').length} изтеглени · ${hr.filter(e => e.type === 'abs').length} поглъщания`;
  const p = D.pull, pr = $('pullrate');
  if (p && p.n >= 5) { const x = p.now / Math.max(p.med, 2), spike = p.now >= 20 && x >= 3;
    pr.innerHTML = `Изтеглени ордери тази минута: <b class="${spike ? 'S' : ''}">${qf(p.now)} BTC</b> (обикновено ${qf(p.med)})${spike ? ` · скок ×${fmt(x, 1)}: някой маха стените` : ''}`; }
  else pr.textContent = 'Изтеглени ордери: трупам поне 5 минути история';
}
let actx = null;
function beep() {
  const sw = $('snd'); if (!sw || !sw.checked) return;
  try { actx = actx || new AudioContext(); const o = actx.createOscillator(), gn = actx.createGain(); o.frequency.value = 880; gn.gain.setValueAtTime(0.0001, actx.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.35); o.connect(gn).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.4); } catch {}
}
{ const sw = $('snd'); if (sw) { try { sw.checked = localStorage.getItem('ams_snd') === '1'; } catch {} sw.addEventListener('change', () => { try { localStorage.setItem('ams_snd', sw.checked ? '1' : '0'); } catch {} if (sw.checked) beep(); }); } }
function status() {
  const s = D.status, el = $('livestat'); if (!el) return;
  if (D.ok === false) { el.innerHTML = '<b class="S">●</b> няма връзка със сървъра на терминала'; return; }
  if (!s) return;
  const dot = v => `<b class="${v === 'на живо' ? 'L' : 'S'}">●</b>`;
  if (s.liq === 'чакам' && s.trades === 'на живо') s.liq = 'на живо (няма ликвидации досега)';
  const first = [...D.heat.keys()].sort((a, b) => a - b)[0];
  el.innerHTML = `${dot(s.trades)} сделки ${s.trades} · ${dot(s.depth)} книга (фючърси + спот) ${s.depth} · ${dot(s.liq.startsWith('на живо') ? 'на живо' : s.liq)} ликвидации ${s.liq}${first ? ` · сноповете са записани от ${hm(first)}` : ''}`;
}

// ---------- interaction: wheel = zoom time, Shift+wheel = zoom price, drag = move, double click = reset ----------
const onAxis = e => { const r = cv.getBoundingClientRect(); return e.clientX - r.left > r.width - 70; };   // the price scale on the right
cv.addEventListener('wheel', e => { e.preventDefault();
  if (e.shiftKey || onAxis(e)) V.pz = Math.min(8, Math.max(0.2, V.pz * (e.deltaY > 0 ? 1.12 : 1 / 1.12)));
  else V.barW = Math.min(160, Math.max(3, V.barW * (e.deltaY > 0 ? 1 / 1.15 : 1.15)));
  draw(); }, { passive: false });
const P = new Map();   // active pointers, for pinch zoom on phones
cv.addEventListener('pointerdown', e => { if (onAxis(e) && e.pointerType !== 'touch') { V.ax = { y: e.clientY, pz: V.pz }; cv.setPointerCapture(e.pointerId); return; }   // drag the scale: up = closer, down = further
  P.set(e.pointerId, e.clientX); V.drag = P.size === 1 ? { x: e.clientX, off: V.off } : null; if (P.size === 2) { const [a, b] = [...P.values()]; V.pinch = { d: Math.abs(a - b) || 1, w: V.barW }; } cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (V.ax) { V.pz = Math.min(8, Math.max(0.2, V.ax.pz * Math.exp((e.clientY - V.ax.y) / 160))); draw(); return; } cv.style.cursor = onAxis(e) ? 'ns-resize' : '';
  const r = cv.getBoundingClientRect(); V.mouse = e.pointerType === 'touch' ? null : { x: e.clientX - r.left, y: e.clientY - r.top };
  if (P.has(e.pointerId)) P.set(e.pointerId, e.clientX);
  if (V.pinch && P.size === 2) { const [a, b] = [...P.values()]; V.barW = Math.min(160, Math.max(3, V.pinch.w * (Math.abs(a - b) || 1) / V.pinch.d)); draw(); return; }
  if (V.drag) V.off = Math.max(-5, Math.min(bars.length - 5, V.drag.off + (e.clientX - V.drag.x) / V.barW)); draw(); });
const up = e => { V.ax = null; P.delete(e.pointerId); V.drag = null; if (P.size < 2) V.pinch = null; draw(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { V.mouse = null; draw(); });
cv.addEventListener('dblclick', () => { V.off = 0; V.pz = 1; V.barW = V.tf === 1 ? 12 : 16; draw(); });
new ResizeObserver(draw).observe(host);

// ---------- controls ----------
for (const b of document.querySelectorAll('.ltg')) { b.classList.toggle('on', !!ON[b.dataset.k]); b.setAttribute('aria-pressed', !!ON[b.dataset.k]);
  b.addEventListener('click', () => { ON[b.dataset.k] = !ON[b.dataset.k]; b.classList.toggle('on', ON[b.dataset.k]); b.setAttribute('aria-pressed', ON[b.dataset.k]); try { localStorage.setItem('ams_live', JSON.stringify(ON)); } catch {} draw(); }); }
for (const b of document.querySelectorAll('.tf[data-tf]')) { b.classList.toggle('on', +b.dataset.tf === V.tf);
  b.addEventListener('click', () => { V.tf = +b.dataset.tf; V.off = 0; V.barW = V.tf === 1 ? 12 : 16; dirty = true; document.querySelectorAll('.tf[data-tf]').forEach(x => x.classList.toggle('on', x === b)); try { localStorage.setItem('ams_tf', V.tf); } catch {} draw(); }); }
const setView = v => {
  const live = v === 'live', tv = v === 'tv', fr = $('tvframe'); if (live && !window.AMS_CLOUD) ensureRec();
  if (fr) { fr.hidden = !tv; if (tv && !fr.src) fr.src = 'tv.html'; }
  for (const t of document.querySelectorAll('.tab[data-v]')) { t.classList.toggle('on', t.dataset.v === v); t.setAttribute('aria-selected', t.dataset.v === v); }
  $('chart').hidden = live || tv; host.hidden = !live; $('botbar').hidden = live || tv; $('livebar').hidden = !live; $('livestat').hidden = !live;
  $('hint').textContent = live ? 'по-ярко = повече BTC в книгата · ◆ отблъскване · □ поглъщане · ● ликвидации в $ (червено: лонгове, зелено: шортове) · колелце = време · влачи скалата вдясно = цена · влачи = мести' + (LOCAL || (window.AMS_CLOUD && !D.cloudFail) ? '' : ' · на сайта книгата се трупа, докато страницата е отворена') : ''; $('hint').hidden = !live;
  try { localStorage.setItem('ams_view', v); } catch {} draw();
};
for (const t of document.querySelectorAll('.tab[data-v]')) t.addEventListener('click', () => setView(t.dataset.v));
setView((() => { try { return localStorage.getItem('ams_view') || 'bot'; } catch { return 'bot'; } })());
window.amsLive = { draw, data: D };
if (location.protocol.startsWith('http')) { let busy = false; const once = async () => { if (busy) return; busy = true; try { await pull(); } finally { busy = false; } }; once(); setInterval(once, 1000); } else { D.ok = false; }
}
