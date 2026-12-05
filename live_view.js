// AMS терминал - "Снопове на живо": топлинна карта на книгата с ордери, footprint на свещите, делта и ликвидациите.
// Данните идват от твоя сървър (/live), който ги записва непрекъснато от Binance.
{
const $ = id => document.getElementById(id);
const fmt = (n, d = 0) => n == null || !isFinite(n) ? '–' : Number(n).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
const hm = t => new Date(t).toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit' });
const dm = t => new Date(t).toLocaleDateString('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit' }).replace(/\.$/, '');
const tl = t => V.tf >= 1440 ? dm(t) : V.tf >= 240 ? dm(t) + ' ' + hm(t) : hm(t);   // time axis: the date on the big timeframes
const usd = x => x >= 1e6 ? fmt(x / 1e6, 1) + ' млн $' : fmt(x / 1e3, 0) + ' хил. $';
const qf = q => q >= 100 ? fmt(q, 0) : q >= 10 ? fmt(q, 1) : fmt(q, 2);
const qc = q => q >= 1e6 ? fmt(q / 1e6, 1) + 'М' : q >= 1e4 ? fmt(q / 1e3, 0) + 'к' : qf(q);   // short, for the cells of the footprint and the labels on the chart
const host = $('live'), cv = document.createElement('canvas'), g = cv.getContext('2d');
cv.setAttribute('aria-label', 'Снопове на живо: топлинна карта на ордерите, footprint и ликвидации'); cv.setAttribute('role', 'img'); host.appendChild(cv);

// ---------- data: BTC from your server (recorded day and night); any other contract from a recorder that runs here in the browser ----------
const mkD = () => ({ ev: [], evKey: new Set(), pull: null, heat: new Map(), heat5: new Map(), candles: new Map(), liq: [], liqKey: new Set(), book: { b: [], a: [] }, status: null, step: 10, since: 0, ok: null });
const DB = mkD(); let DX = null, D = DB;   // DB = bitcoin (the bot's panel and the walls on the chart always read it); D = what this view shows
let dirty = true;
const LOCAL = /localhost|127\.0\.0\.1/.test(location.hostname), BTC = 'BTCUSDT';
const curSym = () => (window.ams && window.ams.sym) || BTC;
let REC = null;   // on the website the recorder runs right here in the browser, from the moment you open "Книга на живо"
function ensureRec() { if (REC || LOCAL || !window.AMSLive) return; REC = AMSLive.createRecorder(); REC.t0 = Date.now(); AMSLive.start(REC, () => {}, { light: true }); }
// the chosen contract when it is not BTC: one recorder at a time, started when the contract is chosen, closed when you pick another one
let RX = null;
const nice = x => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
function dropX() { if (RX && RX.run) RX.run.stop(); RX = null; DX = null; }
async function startX(sym) {
  if (RX && RX.sym === sym) return; dropX(); if (!window.AMSLive || !window.ams) return;
  const me = RX = { sym, rec: null, run: null, t0: Date.now(), unit: sym.replace(/USD[TC1]?$/, ''), pd: 2, sd: 2, K: 1, wmin: 250e3 }; DX = mkD();
  try {
    const A = window.ams, all = await A.seedTickers(), list = await A.symbols(); if (RX !== me) return;
    const tb = all.find(x => x.symbol === BTC), ts = all.find(x => x.symbol === sym), row = list.find(x => x[0] === sym), price = A.last(sym) || +(ts && ts.lastPrice);   // the live price of the chart first
    if (!(price > 0) || !row) throw new Error('няма цена за ' + sym);
    const tick = Math.pow(10, -row[4]), step = Math.max(tick, nice(price * 0.00015));   // BTC's $10 bucket is 0,015% of its price: the same share here
    const ratio = tb && ts && +tb.quoteVolume > 0 ? Math.max(0.01, Math.min(1, +ts.quoteVolume / +tb.quoteVolume)) : 0.05;   // how liquid it is next to BTC
    me.unit = row[1]; me.pd = row[4]; me.sd = Math.max(0, Math.min(row[4], Math.ceil(-Math.log10(step) - 1e-9))); me.K = (+(tb && tb.lastPrice) || A.last(BTC) || 0) / price * ratio; me.wmin = ratio >= 0.8 ? 250e3 : ratio >= 0.3 ? 100e3 : ratio >= 0.1 ? 50e3 : 25e3;   // what counts as a whale here
    me.rec = AMSLive.createRecorder({ step, scale: me.K, minQty: 0, wmin: me.wmin, pdec: row[4] }); me.t0 = Date.now();
    me.run = AMSLive.start(me.rec, () => {}, { light: true, sym, backfill: true, wall: 20 * me.K });   // a wall as big as 20 BTC is in the bitcoin book
  } catch (e) { me.err = e.message; setTimeout(() => { if (RX === me) RX = null; }, 15e3); }   // no price yet or no network: tried again in 15 s
}
const X = () => D !== DB && RX && RX.rec ? RX : null;
const unit = () => D !== DB && RX ? RX.unit : 'BTC', pb = p => { const x = X(); return fmt(p, x ? x.sd : 0); }, pl = p => { const x = X(); return fmt(p, x ? x.pd : 1); };
function take(S, s, shown) {   // what came since the last read goes into the store
  const chg = S.chg instanceof Set ? S.chg : (S.chg = new Set()), five = t => { for (let u = t; u < t + 300e3; u += 60e3) chg.add(u); };   // the minutes that changed: only their bars are worked out again (aggregate)
  // the server sends some columns again unchanged (the 5-minute ones near the 6-hour edge, every read): those are not a change
  const sameCol = (o, c) => !!o && o.b.size === c.b.length && o.a.size === c.a.length && c.b.every(([k, q]) => o.b.get(k) === q) && c.a.every(([k, q]) => o.a.get(k) === q);
  const sameC = (o, c) => !!o && o.o === c.o && o.h === c.h && o.l === c.l && o.c === c.c && o.v === c.v && o.fp.size === c.fp.length && c.fp.every(([k, b, x]) => { const f = o.fp.get(k); return !!f && f[0] === b && f[1] === x; });
  for (const c of s.heat) { if (sameCol(S.heat.get(c.t), c)) continue; S.heat.set(c.t, { b: new Map(c.b), a: new Map(c.a) }); chg.add(c.t); }
  for (const c of s.heat5 || []) { if (sameCol(S.heat5.get(c.t), c)) continue; S.heat5.set(c.t, { b: new Map(c.b), a: new Map(c.a) }); five(c.t); }   // older than 6 hours, in 5-minute columns
  for (const c of s.candles) { if (sameC(S.candles.get(c.t), c)) continue; S.candles.set(c.t, { ...c, fp: new Map(c.fp.map(([k, b, x]) => [k, [b, x]])) }); chg.add(c.t); }
  for (const x of s.liq) { const k = x.t + ':' + x.p + ':' + x.q; if (!S.liqKey.has(k)) { S.liqKey.add(k); S.liq.push(x); } }
  const fresh = [];
  for (const e of s.ev || []) { const k = e.t + ':' + e.type + ':' + e.side + ':' + e.p; if (!S.evKey.has(k)) { S.evKey.add(k); S.ev.push(e); fresh.push(e); } }
  if (shown && S.ok && fresh.some(e => e.type === 'rej')) beep();   // only for events that arrive while you watch, not the history
  S.ev = S.ev.filter(e => e.t >= s.now - 24 * 3600e3); S.pull = s.pull || null;
  const cut = s.now - 6 * 3600e3;
  for (const t of S.heat.keys()) if (t < cut) { S.heat.delete(t); five(t); }   // the oldest minute left: its bars are redone (its 5-minute column may now count instead)
  for (const t of S.heat5.keys()) if (t < s.now - 24 * 3600e3) { S.heat5.delete(t); five(t); }
  for (const t of S.candles.keys()) if (t < cut) { S.candles.delete(t); chg.add(t); }
  if (S.liq.length > 5000) S.liq = S.liq.slice(-5000);
  S.book = s.book; S.status = s.status; S.step = s.step; S.since = s.now; S.ok = true;
}
async function pullBTC(shown) {
  try {
    let s;
    const base = LOCAL ? '' : !DB.cloudFail && window.AMS_CLOUD ? window.AMS_CLOUD : null;   // the website reads the 24/7 cloud recorder
    if (base != null) {
      try { const r = await fetch(base + '/live?since=' + DB.since, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); s = await r.json(); DB.cloud = !LOCAL; }
      catch (e) { if (LOCAL) throw e; DB.cloudFail = true; DB.since = 0; ensureRec(); return; }   // cloud asleep or down: record here in the browser
    } else { if (!REC) return; s = JSON.parse(JSON.stringify(REC.snapshot(Date.now() - REC.t0 < 20e3 ? 0 : DB.since))); /* first 20 s: everything, so the 6 h of 1m candles fetched at start come in */ }
    take(DB, s, shown);
    if (window.amsSetLines && Date.now() - (DB.linesAt || 0) > 10e3) { DB.linesAt = Date.now(); window.amsSetLines(); }
  } catch (e) { DB.ok = false; }
}
async function pull() {
  const sym = curSym(), fx = !!(window.ams && window.ams.isFx && window.ams.isFx()), other = sym !== BTC && !fx, was = D;   // a currency pair has no order book here: the view stays on bitcoin and says so
  await pullBTC(!other);
  if (other) {
    if (RX && RX.sym !== sym) dropX();
    if (!RX) startX(sym);   // from the moment the contract is chosen, wherever you look: when you open Книга на живо or Китове there is already something recorded
    if (RX && RX.sym === sym && RX.rec) { try { take(DX, JSON.parse(JSON.stringify(RX.rec.snapshot(Date.now() - RX.t0 < 20e3 ? 0 : DX.since))), true); } catch (e) { DX.ok = false; } }
    D = DX || (DX = mkD());
  } else { if (RX) dropX(); D = DB; }
  window.amsUnit = D !== DB && RX ? RX.unit : '';   // for the English texts: the unit takes the place of BTC
  if (D !== was) { V.off = 0; V.pz = 1; V.py = 0; V.ax = null; } setHint();
  dirty = true; renderEvents(); renderKeys(); draw();
}

// ---------- view state ----------
const ON = (() => { try { return Object.assign({ heat: true, fp: true, liq: true, book: true, ev: true, lmap: true, imp: false }, JSON.parse(localStorage.getItem('ams_live') || '{}')); } catch { return { heat: true, fp: true, liq: true, book: true, ev: true, lmap: true }; } })();
const V = { tf: +(localStorage.getItem('ams_tf') || 1), barW: 12, off: 0, pz: 1, py: 0, ppx: 0, mouse: null, drag: null };   // py = how far the view is moved up/down, in $
let bars = [], heatAgg = new Map(), qRef = 1;
let FINE = [], fineR = 0;   // [time, { b, a }] slices of fineRes() minutes
// how many minutes one slice of the heatmap covers: at least ~2 px wide, and a whole number of slices per candle
const fineRes = () => { const need = 2 * V.tf / Math.max(1, V.barW); return [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 480, 720, 1440].find(r => r >= need && V.tf % r === 0) || V.tf; };
// The server keeps the order book and candles only for the last 6 hours (memory on the free plan). Older candles of the chosen timeframe
// come straight from Binance, so the chart is full; they have no heatmap and no footprint, because nothing was recorded then.
const HIST = new Map(), histAt = new Map();
async function loadHist(tf) { if (Date.now() - (histAt.get(tf) || 0) < 5 * 60e3) return; histAt.set(tf, Date.now());
  try { const a = await fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${BTC}&interval=${tf >= 1440 ? tf / 1440 + 'd' : tf >= 60 ? tf / 60 + 'h' : tf + 'm'}&limit=1000`).then(r => r.json()); if (!Array.isArray(a)) return;
    HIST.set(tf, a.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5] }))); AG = null; dirty = true; draw(); } catch (e) { histAt.delete(tf); } }

let AG = null;   // what aggregate() worked out last time: kept, so a new second only redoes the bars it touched
function aggregate() {   // minute data -> bars of the chosen timeframe (candles summed, order book averaged)
  loadHist(V.tf);
  const ms = V.tf * 60e3, r = fineRes(), rm = r * 60e3, key = V.tf + ':' + r;
  const full = !AG || AG.key !== key || AG.D !== D || D.full, chg = D.chg instanceof Set ? D.chg : new Set();
  if (!full && !chg.size) { dirty = false; return; }   // nothing new
  // which bars (B) and which thin slices (S) are worked out again: those holding a changed minute; all of them after a change of timeframe, contract or zoom
  const SB = new Set([...chg].map(t => Math.floor(t / ms) * ms)), SF = new Set([...chg].map(t => Math.floor(t / rm) * rm));
  const inB = full ? () => true : t => SB.has(t), inF = full ? () => true : t => SF.has(t);
  if (full) AG = { key, D, C: new Map(), H: new Map(), F: new Map() };
  const { C, H, F } = AG; D.chg = new Set(); D.full = false;
  for (const t of [...C.keys()]) if (inB(t)) C.delete(t);
  for (const t of [...H.keys()]) if (inB(t)) H.delete(t);
  for (const t of [...F.keys()]) if (inF(t)) F.delete(t);
  let first = Infinity; for (const t of D.candles.keys()) first = Math.min(first, Math.floor(t / ms) * ms);   // the first recorded bar
  for (const c of [...D.candles.values()].filter(c => inB(Math.floor(c.t / ms) * ms)).sort((a, b) => a.t - b.t)) {
    const t = Math.floor(c.t / ms) * ms; let x = C.get(t);
    if (!x) { x = { t, o: c.o, h: c.h, l: c.l, c: c.c, v: 0, fp: new Map(), hasFp: false }; C.set(t, x); }
    x.h = Math.max(x.h, c.h); x.l = Math.min(x.l, c.l); x.c = c.c; x.v += c.v;
    for (const [k, f] of c.fp) { const y = x.fp.get(k) || [0, 0]; y[0] += f[0]; y[1] += f[1]; x.fp.set(k, y); x.hasFp = true; }
  }
  // history from Binance where nothing was recorded; where the first recorded bar only covers part of its time, Binance gives its true open/high/low
  // (that correction is the same however many times it is made, so the first bar gets it every time)
  for (const k of HIST.get(V.tf) || []) { const x = C.get(k.t);
    if (k.t === first) { if (x && !x.hist) { x.o = k.o; x.h = Math.max(x.h, k.h); x.l = Math.min(x.l, k.l); } continue; }
    if (!inB(k.t)) continue; if (!x) C.set(k.t, { t: k.t, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v, fp: new Map(), hasFp: false, hist: true }); }
  // the book of each bar (for the hover box and the brightness scale) and, for drawing, of each small slice of time (FINE): an order that
  // stands for hours is then one line through all the candles, not a block per candle
  const fresh = new Set(), add = (M, t, col, w) => { let x = M.get(t); if (!x) { x = { n: 0, b: new Map(), a: new Map() }; M.set(t, x); fresh.add(x); } x.n += w; for (const sd of ['b', 'a']) for (const [k, q] of col[sd]) x[sd].set(k, (x[sd].get(k) || 0) + q * w); };
  for (const [t0, col] of D.heat) { const b = Math.floor(t0 / ms) * ms, f = Math.floor(t0 / rm) * rm; if (inB(b)) add(H, b, col, 1); if (inF(f)) add(F, f, col, 1); }
  for (const [t0, col] of D.heat5) { if (D.heat.has(t0)) continue; const b = Math.floor(t0 / ms) * ms; if (inB(b)) add(H, b, col, 5);
    for (let u = t0; u < t0 + 300e3; u += 60e3) { const f = Math.floor(u / rm) * rm; if (inF(f)) add(F, f, col, 1); } }
  for (const x of fresh) for (const m of [x.b, x.a]) for (const [k, q] of m) m.set(k, q / x.n);   // only the buckets made now: the kept ones are already averaged
  FINE = [...F].sort((a, b) => a[0] - b[0]); fineR = r;
  bars = [...C.values()].sort((a, b) => a.t - b.t);
  for (const b of bars) { if (!inB(b.t)) continue; let buy = 0, sell = 0, poc = null, pv = -1; for (const [k, f] of b.fp) { buy += f[0]; sell += f[1]; if (f[0] + f[1] > pv) { pv = f[0] + f[1]; poc = k; } } b.buy = buy; b.sell = sell; b.poc = poc; }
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
    g.fillText(D !== DB ? (RX && RX.err ? 'Данните за този инструмент не се заредиха. Пробвам пак след малко.' : 'Събирам данни от Binance…') : D.ok === false ? (/localhost|127\.0\.0\.1/.test(location.hostname) ? 'Няма връзка със сървъра на терминала. Пусни START_TERMINAL.bat.' : 'Книгата на живо върви само в терминала на компютъра (START_TERMINAL.bat).') : 'Събирам данни от Binance…', W / 2, H / 2);
    return;
  }
  const bw = V.barW, xAt = i => R - 14 - (n - 1 - i - V.off + 0.5) * bw;   // centre of bar i
  let i0 = n - 1, i1 = 0;
  for (let i = 0; i < n; i++) { const x = xAt(i); if (x > -bw && x < R + bw) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); } }
  let lo = Infinity, hi = -Infinity;
  for (let i = i0; i <= i1; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
  const last = bars[n - 1].c, mid = (lo + hi) / 2 + V.py, half = Math.max((hi - lo) / 2 * 1.35, last * 0.0025) * V.pz;
  const pHi = mid + half, pLo = mid - half, Y = p => top + (pHi - p) / (pHi - pLo) * (plotB - top); V.ppx = (pHi - pLo) / Math.max(1, plotB - top);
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
    const thr = ON.imp ? impThr(qs) : 0;   // "Само важното": the small orders are not drawn at all
    var lvl = q => Math.min(255, Math.round(255 * dim * (q <= qMed ? 0.28 * q / qMed : 0.28 + 0.72 * Math.min(1, (q - qMed) / Math.max(1e-9, qRef - qMed)))));
    if (fineR !== fineRes()) aggregate();   // zoomed: the slices are rebuilt to stay ~2 px wide
    const ms = V.tf * 60e3, rm = fineR * 60e3, tA = bars[i0].t, tB = bars[i1].t + ms, bi = new Map(); for (let i = i0; i <= i1; i++) bi.set(bars[i].t, i);
    const xT = t => { const b0 = Math.floor(t / ms) * ms, i = bi.get(b0); return i == null ? null : xAt(i) - bw / 2 + (t - b0) / ms * bw; }, sw = rm / ms * bw;
    const run = new Map(), flush = (k, r) => { g.fillStyle = LUT[r.L]; g.fillRect(r.x0, Y(k + step / 2), r.x1 - r.x0 + 0.6, Math.max(1, px1)); };
    for (const [t, c] of FINE) { if (t + rm <= tA || t >= tB) continue; const x = xT(t); if (x == null) continue;
      const seen = new Set();
      for (const m of [c.b, c.a]) for (const [k, q] of m) { if (k < pLo - step || k > pHi + step || q < thr) continue;
        const L = lvl(q) & ~3, key = (m === c.b ? 'b' : 'a') + k, r = run.get(key); seen.add(key);   // a level that keeps the same brightness is one long rectangle
        if (r && r.L === L && Math.abs(r.x1 - x) < 1.5) r.x1 = x + sw; else { if (r) flush(r.k, r); run.set(key, { k, L, x0: x, x1: x + sw }); } }
      for (const [key, r] of run) if (!seen.has(key)) { flush(r.k, r); run.delete(key); } }
    for (const r of run.values()) flush(r.k, r);
  }
  // grid
  const pStep = niceStep((pHi - pLo) / Math.max(3, (plotB - top) / 56));
  g.strokeStyle = amsA('w', .05); g.lineWidth = 1;
  for (let p = Math.ceil(pLo / pStep) * pStep; p <= pHi; p += pStep) { g.beginPath(); g.moveTo(0, Math.round(Y(p)) + 0.5); g.lineTo(R, Math.round(Y(p)) + 0.5); g.stroke(); }

  // карта на бъдещите ликвидации (оценка, liqmap.js): ленти от десния край; червено под цената = лонгове, които ще изгорят, ако цената слезе дотам,
  // зелено над цената = шортове, ако се качи. Най-голямото струпване над и под цената е „магнит“ с надпис.
  const lmLab = [];
  if (ON.lmap && window.amsLiqMap) { const lm = window.amsLiqMap.get(X() ? X().sym : 'BTCUSDT');
    if (lm && lm.ok) { const st = lm.step, hpx = Math.max(1, (plotB - top) / (pHi - pLo) * st), maxW = Math.min(260, R * 0.3), vis = [];
      for (const [B, red] of [[lm.L, true], [lm.S, false]]) for (const [k, v] of B) if (k >= pLo - st && k <= pHi + st && (red ? k < last : k > last)) vis.push([k, v, red]);
      const mx = Math.max(1, ...vis.map(x => x[1]));
      for (const [k, v, red] of vis) { const w = maxW * v / mx; g.fillStyle = red ? `rgba(246,70,93,${(0.25 + 0.55 * v / mx).toFixed(3)})` : `rgba(14,203,129,${(0.25 + 0.55 * v / mx).toFixed(3)})`; g.fillRect(R - w, Y(k + st / 2), w, Math.max(1, hpx - 0.5)); }
      const mag = red => { let best = null; const B = red ? lm.L : lm.S; for (const [k] of B) { if (red ? k >= last : k <= last) continue; if (Math.abs(k - last) / last > 0.12) continue; let s3 = 0; for (let d = -2; d <= 2; d++) s3 += B.get(k + d * st) || 0; if (!best || s3 > best[1]) best = [k, s3]; } return best; };
      for (const red of [false, true]) { const b = mag(red); if (!b || b[1] < 1e6) continue; const y = Y(b[0]); if (y < top + 8 || y > plotB - 8) continue;
        lmLab.push({ x: R - 6, y, c: red ? amsC('dn2') : amsC('up2'), t: `магнит ${red ? '↓' : '↑'} ${pb(b[0])} · ${red ? 'лонгове' : 'шортове'} ${usd(b[1])} · ${b[0] > last ? '+' : '−'}${fmt(Math.abs(b[0] / last - 1) * 100, 1)}%` }); } }
    else if (lm && lm.err) lmLab.push({ x: R - 6, y: top + 12, c: amsC('mute'), t: 'картата на ликвидациите не се зареди: ' + lm.err }); }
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
        if (h >= 11) { g.fillStyle = amsC('ink'); g.textAlign = 'right'; g.fillText(qc(f[1]), x - 4, y0 + h / 2); g.textAlign = 'left'; g.fillText(qc(f[0]), x + 4, y0 + h / 2); }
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
  // and the $ amount is written in it (or next to it).
  if (ON.liq) {
    const ms = V.tf * 60e3, idx = new Map(), tA = bars[i0].t, tB = bars[i1].t + ms, kf = v => v >= 1e6 ? fmt(v / 1e6, v >= 1e7 ? 0 : 1) + 'М' : v >= 1e3 ? fmt(v / 1e3, 0) + 'к' : '<1к';
    for (let i = i0; i <= i1; i++) idx.set(bars[i].t, i);
    const grp = new Map(), band = Math.max(step, (pHi - pLo) / (plotB - top) * 14);   // about 14 px of price
    for (const L of D.liq) {
      if (L.t < tA || L.t >= tB) continue;
      const bt = Math.floor(L.t / ms) * ms, j = idx.get(bt); if (j == null) continue;
      if (L.p > bars[j].h * 1.003 || L.p < bars[j].l * 0.997) continue;   // outside its candle: a bad message from the exchange, not a real liquidation
      const k = bt + '|' + L.side + '|' + Math.round(L.p / band), v = L.p * L.q, o = grp.get(k);
      if (o) { o.v += v; o.pv += L.p * v; o.tv += (L.t % ms) * v; } else grp.set(k, { j, side: L.side, v, pv: L.p * v, tv: (L.t % ms) * v });
    }
    const bub = [...grp.values()].map(o => ({ x: xAt(o.j) - bw / 2 + (o.tv / o.v / ms) * bw, y: Y(o.pv / o.v), r: Math.min(32, 3 + Math.sqrt(o.v) / 80), v: o.v, red: o.side === 'long' })).sort((p, q) => p.v - q.v);
    // "Само важното": only the biggest liquidations (from 500 000 $ and the top tenth in view, at most 25)
    let show = bub; if (ON.imp) { const p90 = bub.length ? bub[Math.floor(bub.length * 0.9)].v : 0; show = bub.filter(b => b.v >= Math.max(5e5 * wallK(), p90)).slice(-25); }
    for (const b of show) {   // small first, the big ones on top
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fillStyle = b.red ? 'rgba(246,70,93,.45)' : 'rgba(14,203,129,.45)'; g.fill();
      g.lineWidth = 1; g.strokeStyle = b.red ? '#f6465d' : '#0ecb81'; g.stroke();
    }
    g.textAlign = 'center'; const used = []; let out = 0; g.font = '600 9.5px JetBrains Mono, Consolas, monospace'; const cw = g.measureText('0').width;   // a monospace font: the width is the length
    for (const b of show.slice(-80).reverse()) {   // amounts on the 80 biggest only (each label is checked against the others): inside the bubble when it fits, otherwise next to it
      const s = kf(b.v), wi = s.length * cw;
      const hit = (x, y, w) => used.some(u => Math.abs(u.x - x) < (u.w + w) / 2 && Math.abs(u.y - y) < 12);
      if (wi + 5 <= b.r * 2) { if (!hit(b.x, b.y, wi + 4)) { g.fillStyle = amsC('ink'); g.fillText(s, b.x, b.y + 0.5); used.push({ x: b.x, y: b.y, w: wi + 4 }); } continue; }
      if (b.v < 20e3 || out >= 60) continue;
      const w = wi + 6, x = b.x + b.r + 3 + w / 2, y = b.y;
      if (hit(x, y, w)) continue; used.push({ x, y, w }); out++;
      g.fillStyle = amsA('bg', .78); g.fillRect(x - w / 2, y - 7, w, 14); g.fillStyle = b.red ? amsC('dn2') : amsC('up2'); g.fillText(s, x, y + 0.5);
    }
  }
  for (const m of lmLab) { g.font = '600 10.5px JetBrains Mono, Consolas, monospace'; g.textAlign = 'right'; const w = g.measureText(m.t).width + 10; g.fillStyle = amsA('bg', .88); g.fillRect(m.x - w, m.y - 8, w, 16); g.fillStyle = m.c; g.fillText(m.t, m.x - 5, m.y + 0.5); }   // магнитите отгоре, за да се четат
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
        const s = `отблъсна ${qc(e.q)}`; if (!labeled.has(e) || !free(x + 8, y, g.measureText(s).width + 6)) continue; g.fillStyle = amsA('bg', .8); g.fillRect(x + 8, y - 7, g.measureText(s).width + 6, 14); g.fillStyle = amsC('acc2'); g.fillText(s, x + 11, y); }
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
    { const used = []; for (const [k, q] of rows.sort((a, b) => b[1] - a[1])) { const y = Y(k) - 6; if (used.some(u => Math.abs(u - y) < 12)) continue; used.push(y); g.fillStyle = amsC('ink'); g.fillText(qc(q) + ' ' + unit(), x0 + BOOK - 4, y); if (used.length >= 4) break; } }   // най-големите 4 нива, без застъпване
    g.fillStyle = amsC('mute'); g.textAlign = 'left'; g.fillText('книга сега', x0 + 6, top + 8);
  }
  // price axis
  g.fillStyle = amsC('bg'); g.fillRect(W - AX, 0, AX, H); g.strokeStyle = amsC('line'); g.beginPath(); g.moveTo(W - AX + 0.5, 0); g.lineTo(W - AX + 0.5, H - AB); g.stroke();
  g.fillStyle = amsC('mute'); g.textAlign = 'left'; g.font = '11px JetBrains Mono, Consolas, monospace';
  for (let p = Math.ceil(pLo / pStep) * pStep; p <= pHi; p += pStep) if (Y(p) > top + 6 && Y(p) < plotB - 6) g.fillText(X() ? fmt(p, Math.max(X().sd, Math.min(X().pd, Math.ceil(-Math.log10(pStep) - 1e-9)))) : fmt(p), W - AX + 6, Y(p));
  const up = last >= bars[n - 1].o; g.fillStyle = up ? '#0ecb81' : '#f6465d'; g.fillRect(W - AX + 1, yl - 9, AX - 1, 18); g.fillStyle = amsC('bg'); g.fillText(pl(last), W - AX + 5, yl);
  // time axis
  g.fillStyle = amsC('mute'); g.textAlign = 'center';
  const every = Math.max(1, Math.ceil((V.tf >= 240 && V.tf < 1440 ? 110 : 80) / bw));
  for (let i = i0; i <= i1; i++) if (Math.floor(bars[i].t / (V.tf * 60e3)) % every === 0) { const x = xAt(i); if (x > 20 && x < R - 20) g.fillText(tl(bars[i].t), x, H - AB / 2); }

  // crosshair + what is at that price
  const M = V.mouse;
  if (M && M.x < R && M.y > top && M.y < plotB && !V.drag) {
    g.strokeStyle = amsA('acc', .6); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(M.x, top); g.lineTo(M.x, plotB); g.moveTo(0, M.y); g.lineTo(R, M.y); g.stroke(); g.setLineDash([]);
    const p = pHi - (M.y - top) / (plotB - top) * (pHi - pLo), k = Math.round(p / step) * step;
    let i = Math.round(n - 1 - V.off + 0.5 - (R - 14 - M.x) / bw); i = Math.max(0, Math.min(n - 1, i));
    const b = bars[i], c = heatAgg.get(b.t), qb = c ? (c.b.get(k) || 0) : 0, qa = c ? (c.a.get(k) || 0) : 0;
    let buy = 0, sell = 0; for (const [kk, f] of b.fp) if (Math.abs(kk - k) <= step / 2) { buy += f[0]; sell += f[1]; }
    const lines = [`${hm(b.t)} · ${pb(p)} $`, qb + qa > 0 ? `в книгата: ${qf(qb + qa)} ${unit()} (${qb >= qa ? 'купувачи' : 'продавачи'})` : 'в книгата: празно', b.hasFp ? `сделки тук: купени ${qf(buy)} · продадени ${qf(sell)}` : 'сделки: преди записа', b.hasFp ? `свещ: делта ${b.buy - b.sell >= 0 ? '+' : ''}${qf(b.buy - b.sell)} ${unit()}` : (b.hist ? 'свещ: от Binance, без запис на сделките' : 'свещ: няма сделки')];
    const near = D.liq.filter(L => Math.abs(Y(L.p) - M.y) < 10 && Math.abs(L.t - b.t - V.tf * 30e3) < V.tf * 60e3);
    if (near.length) { const sum = sd => near.filter(L => L.side === sd).reduce((a, L) => a + L.p * L.q, 0), l = sum('long'), sh = sum('short'); if (l) lines.push(`ликвидирани лонгове: ${usd(l)}`); if (sh) lines.push(`ликвидирани шортове: ${usd(sh)}`); }
    if (ON.lmap && window.amsLiqMap) { const lm = window.amsLiqMap.get(X() ? X().sym : 'BTCUSDT'); if (lm && lm.ok) { const kk = Math.round(p / lm.step) * lm.step; let l = 0, sh = 0; for (let d = -1; d <= 1; d++) { l += lm.L.get(kk + d * lm.step) || 0; sh += lm.S.get(kk + d * lm.step) || 0; }
      if (l >= 1e4 && p < last) lines.push(`ще изгорят тук лонгове: ~${usd(l)} (оценка)`); if (sh >= 1e4 && p > last) lines.push(`ще изгорят тук шортове: ~${usd(sh)} (оценка)`); } }
    for (const e of D.ev.filter(e => Math.abs(Y(e.p) - M.y) < 9 && Math.floor(e.t / (V.tf * 60e3)) * V.tf * 60e3 === b.t).slice(-2)) lines.push(evText(e));
    g.font = '11px JetBrains Mono, Consolas, monospace'; const tw = Math.max(...lines.map(l => g.measureText(l).width)) + 18, th = lines.length * 16 + 10;
    let tx = M.x + 14, ty = M.y + 14; if (tx + tw > R) tx = M.x - tw - 14; if (ty + th > plotB) ty = M.y - th - 14;
    g.fillStyle = amsA('panel', .94); g.fillRect(tx, ty, tw, th); g.strokeStyle = amsA('acc', .6); g.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
    g.textAlign = 'left'; lines.forEach((l, j) => { g.fillStyle = j ? amsC('body') : amsC('acc2'); g.fillText(l, tx + 9, ty + 13 + j * 16); });
    g.fillStyle = amsC('acc'); g.fillRect(W - AX + 1, M.y - 9, AX - 1, 18); g.fillStyle = amsC('bg'); g.fillText(pb(p), W - AX + 5, M.y);
  }
  status();
}
// "Само важното": which walls count and the key levels next to the chart. Only facts from the book (size, distance, how long it stands,
// growing or thinning, how many times it turned the price); no forecast: a big wall can still be pulled.
const wallK = () => D !== DB && RX ? RX.K : 1;   // 20 BTC in the bitcoin book = the same share of a thinner contract's book
function impThr(qs) { const s = qs.slice().sort((a, b) => a - b); return Math.max(20 * wallK(), s[Math.floor(s.length * 0.9)] || 0); }   // qs: the sizes in view
function renderKeys() {
  const el = $('lvkeys'); if (!el) return; el.hidden = !ON.imp || !!$('livebar').hidden; if (el.hidden) return;
  const bk = D.book || { b: [], a: [] }, last = bars.length ? bars[bars.length - 1].c : 0;
  if (!last || !bk.b.length || !bk.a.length) { el.innerHTML = '<p class="note">Чакам книгата…</p>'; return; }
  const thr = impThr([...bk.b, ...bk.a].map(x => x[1])), cols = [...D.heat].sort((a, b) => b[0] - a[0]), now = Date.now(), st = D.step;
  const near = (m, k) => m ? Math.max(m.get(k) || 0, m.get(k - st) || 0, m.get(k + st) || 0) : 0;
  const row = (k, q, sd, lo, hi, tot) => {   // k, q: the biggest bucket of the wall (for how long it stands); lo–hi and tot: the whole wall
    // how long it stands: back through the minutes while it was there with at least half its size; up to 2 empty minutes in a row
    // are skipped (the minute of a deploy or the current one that is still filling), a third ends it
    let from = null, miss = 0; for (const [t, c] of cols) { if (near(c[sd], k) >= q * 0.5) { from = t; miss = 0; } else if (++miss > 2) break; }
    const age = from == null ? 0 : Math.max(0, Math.round((now - from) / 60e3)), all = from != null && from === cols[cols.length - 1][0];
    const c10 = cols.find(([t]) => t <= now - 10 * 60e3), q10 = c10 ? near(c10[1][sd], k) : 0, ch = q10 > 0 ? q / q10 - 1 : null;
    const rej = D.ev.filter(e => e.type === 'rej' && e.side === (sd === 'b' ? 'bid' : 'ask') && Math.abs(e.p - k) <= st).length;
    const span = cols.length ? (now - cols[cols.length - 1][0]) / 3600e3 : 0, ageT = all && cols.length > 30 ? (span >= 5.9 ? `стои над ${Math.floor(span)} ч` : 'от началото на записа') : age < 60 ? `стои ${age} мин` : `стои ${Math.floor(age / 60)} ч ${age % 60} мин`;
    const tr = age < 5 ? 'нова' : ch == null ? 'държи' : ch > 0.2 ? `расте +${Math.round(ch * 100)}%` : ch < -0.2 ? `изтънява −${Math.round(-ch * 100)}%` : 'държи';
    const usd = tot * k >= 1e6 ? fmt(tot * k / 1e6, 1) + ' млн $' : Math.round(tot * k / 1e3) + ' хил $';
    return `<div class="kl ${sd === 'b' ? 'L' : 'S'}"><b>${lo === hi ? pb(k) : pb(lo) + '–' + pb(hi)}</b><span>${qf(tot)} ${unit()} · ${usd}</span><span>${fmt((k / last - 1) * 100, 2)}%</span><span>${ageT}</span><span>${tr}</span><span>${rej ? `${rej} ${rej === 1 ? 'отблъскване' : 'отблъсквания'}` : ''}</span></div>`; };
  // one wall spread over neighbouring $10 buckets is one level, not two rows
  const top = (arr, above) => { const big = arr.filter(([k, q]) => q >= thr && (above ? k > last : k < last)).sort((a, b) => a[0] - b[0]), W = [];
    for (const [k, q] of big) { const w = W[W.length - 1]; if (w && k - w.hi <= st + 1e-9) { w.hi = k; w.tot += q; if (q > w.q) { w.q = q; w.k = k; } } else W.push({ lo: k, hi: k, k, q, tot: q }); }
    return W.sort((a, b) => b.tot - a.tot).slice(0, 3).sort((a, b) => above ? a.lo - b.lo : b.lo - a.lo); };
  const A = top(bk.a, true), B = top(bk.b, false);
  el.innerHTML = `<div class="klh">Съпротиви: продавачи над цената</div>${A.length ? A.map(w => row(w.k, w.q, 'a', w.lo, w.hi, w.tot)).join('') : '<p class="note">Няма стена над прага.</p>'}`
    + `<div class="klh">Подкрепи: купувачи под цената</div>${B.length ? B.map(w => row(w.k, w.q, 'b', w.lo, w.hi, w.tot)).join('') : '<p class="note">Няма стена над прага.</p>'}`
    + `<p class="note">Само стените от ${qf(thr)} ${unit()} нагоре. Това са факти от книгата сега, не прогноза: голяма стена може да бъде изтеглена (блъф), затова гледай дали стои и дали вече е отблъсвала цената.</p>`;
}
function niceStep(x) { const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; }

const EVN = { rej: 'ОТБЛЪСКВАНЕ', pull: 'ИЗТЕГЛЕН', abs: 'ПОГЛЪЩАНЕ' };
function evText(e) {
  const who = e.side === 'bid' ? 'купувачи' : 'продавачи';
  if (e.type === 'rej') return `стена ${qf(e.q)} ${unit()} ${who} на ${pb(e.p)} удържа; цената се върна с ${pb(e.away)} $`;
  if (e.type === 'pull') return `${qf(e.q)} ${unit()} ${who} на ${pb(e.p)} изчезнаха, без да са търгувани`;
  return `${qf(e.q)} ${unit()} ${e.side === 'bid' ? 'продажби' : 'покупки'} в стената ${who} на ${pb(e.p)} и тя удържа`;
}
function renderEvents() {
  const el = $('evlog'); if (!el) return;
  const list = D.ev.slice(-40).reverse();
  el.innerHTML = list.length ? list.map(e => `<div class="ev ${e.type}"><span class="t">${hm(e.t)}</span><b class="${e.side === 'bid' ? 'L' : 'S'}">${EVN[e.type]}</b><span>${evText(e)}</span></div>`).join('')
    : '<p class="note">Още няма събития. Появяват се, когато голяма стена в книгата отблъсне цената, изчезне, без да е търгувана, или погълне агресивни сделки.</p>';
  const hr = D.ev.filter(e => e.t >= (D.since || Date.now()) - 3600e3);
  $('evsub').textContent = `за последния час: ${hr.filter(e => e.type === 'rej').length} отблъсквания · ${hr.filter(e => e.type === 'pull').length} изтеглени · ${hr.filter(e => e.type === 'abs').length} поглъщания`;
  const p = D.pull, pr = $('pullrate');
  const K = X() ? X().K : 1; if (p && p.n >= 5) { const x = p.now / Math.max(p.med, 2 * K), spike = p.now >= 20 * K && x >= 3;
    // walls vanish only a few times an hour, so "this minute vs usual" read 0 vs 0 nearly always: say what was pulled in the last 30 minutes
    const last = D.ev.filter(e => e.type === 'pull' && e.t >= Date.now() - 30 * 60e3), b = last.filter(e => e.side === 'bid').reduce((a, e) => a + e.q, 0), sk = last.filter(e => e.side !== 'bid').reduce((a, e) => a + e.q, 0);
    pr.innerHTML = spike ? `<b class="S">Скок: ${qf(p.now)} ${unit()} изтеглени тази минута, ×${fmt(x, 1)} над обичайното: някой маха стените</b>`
      : last.length ? `Изтеглени стени за последните 30 мин: купувачи <b class="L">${qf(b)} ${unit()}</b> · продавачи <b class="S">${qf(sk)} ${unit()}</b> (${last.length} ${last.length === 1 ? 'стена' : 'стени'})`
      : 'Изтеглени стени за последните 30 мин: няма'; }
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
  if (D !== DB) {   // another contract: recorded here in the browser, from the moment its recorder started
    if (!s) { el.innerHTML = RX && RX.err ? '<b class="S">●</b> няма данни за този инструмент, пробвам пак' : '<b class="S">●</b> свързвам се с Binance…'; return; }
    const dt = v => `<b class="${v === 'на живо' ? 'L' : 'S'}">●</b>`, lq = s.liq === 'чакам' && s.trades === 'на живо' ? 'на живо (няма ликвидации досега)' : s.liq;
    el.innerHTML = `${dt(s.trades)} сделки ${s.trades} · ${dt(s.depth)} книга (фючърси) ${s.depth} · ${dt(lq.startsWith('на живо') ? 'на живо' : lq)} ликвидации ${lq} · записва се в браузъра ти от ${hm(RX ? RX.t0 : s.since)}, докато страницата е отворена`; return; }
  if (D.ok === false) { el.innerHTML = '<b class="S">●</b> няма връзка със сървъра на терминала'; return; }
  if (!s) return;
  const dot = v => `<b class="${v === 'на живо' ? 'L' : 'S'}">●</b>`;
  if (s.liq === 'чакам' && s.trades === 'на живо') s.liq = 'на живо (няма ликвидации досега)';
  const first = [...D.heat.keys()].sort((a, b) => a - b)[0];
  el.innerHTML = `${dot(s.trades)} сделки ${s.trades} · ${dot(s.depth)} книга (фючърси + спот) ${s.depth} · ${dot(s.liq.startsWith('на живо') ? 'на живо' : s.liq)} ликвидации ${s.liq}${first ? ` · сноповете са записани от ${hm(first)}; по-старите свещи са от Binance, без книга` : ''}`;
}

// ---------- interaction: wheel = zoom time, Shift+wheel = zoom price, drag = move (left/right and up/down), double click = reset ----------
const onAxis = e => { const r = cv.getBoundingClientRect(); return e.clientX - r.left > r.width - 70; };   // the price scale on the right
cv.addEventListener('wheel', e => { e.preventDefault();
  if (e.shiftKey || onAxis(e)) V.pz = Math.min(8, Math.max(0.2, V.pz * (e.deltaY > 0 ? 1.12 : 1 / 1.12)));
  else V.barW = Math.min(160, Math.max(3, V.barW * (e.deltaY > 0 ? 1 / 1.15 : 1.15)));
  draw(); }, { passive: false });
const P = new Map();   // active pointers, for pinch zoom on phones
cv.addEventListener('pointerdown', e => { if (onAxis(e) && !P.size) { V.ax = { y: e.clientY, pz: V.pz }; cv.setPointerCapture(e.pointerId); return; }   // drag the scale (mouse or finger): up = closer, down = further
  P.set(e.pointerId, e.clientX); V.drag = P.size === 1 ? { x: e.clientX, y: e.clientY, off: V.off, py: V.py } : null; if (P.size === 2) { const [a, b] = [...P.values()]; V.pinch = { d: Math.abs(a - b) || 1, w: V.barW }; } cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (V.ax) { V.pz = Math.min(8, Math.max(0.2, V.ax.pz * Math.exp((e.clientY - V.ax.y) / 160))); draw(); return; } cv.style.cursor = onAxis(e) ? 'ns-resize' : '';
  const r = cv.getBoundingClientRect(); V.mouse = e.pointerType === 'touch' ? null : { x: e.clientX - r.left, y: e.clientY - r.top };
  if (P.has(e.pointerId)) P.set(e.pointerId, e.clientX);
  if (V.pinch && P.size === 2) { const [a, b] = [...P.values()]; V.barW = Math.min(160, Math.max(3, V.pinch.w * (Math.abs(a - b) || 1) / V.pinch.d)); draw(); return; }
  if (V.drag) { V.off = Math.max(-5, Math.min(bars.length - 5, V.drag.off + (e.clientX - V.drag.x) / V.barW));
    V.py = V.drag.py + (e.clientY - V.drag.y) * V.ppx; }   // the view also moves up/down, with the mouse and with a finger (the chart never scrolled the page: touch-action none)
  draw(); });
const up = e => { V.ax = null; P.delete(e.pointerId); V.drag = null; if (P.size < 2) V.pinch = null; draw(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { V.mouse = null; draw(); });
cv.addEventListener('dblclick', () => { V.off = 0; V.pz = 1; V.py = 0; V.barW = V.tf === 1 ? 12 : 16; draw(); });
new ResizeObserver(draw).observe(host);

// ---------- controls ----------
for (const b of document.querySelectorAll('.ltg')) { b.classList.toggle('on', !!ON[b.dataset.k]); b.setAttribute('aria-pressed', !!ON[b.dataset.k]);
  b.addEventListener('click', () => { ON[b.dataset.k] = !ON[b.dataset.k]; b.classList.toggle('on', ON[b.dataset.k]); b.setAttribute('aria-pressed', ON[b.dataset.k]); try { localStorage.setItem('ams_live', JSON.stringify(ON)); } catch {} renderKeys(); draw(); }); }
for (const b of document.querySelectorAll('.tf[data-tf]')) { b.classList.toggle('on', +b.dataset.tf === V.tf);
  b.addEventListener('click', () => { V.tf = +b.dataset.tf; V.off = 0; V.py = 0; V.barW = V.tf === 1 ? 12 : 16; dirty = true; document.querySelectorAll('.tf[data-tf]').forEach(x => x.classList.toggle('on', x === b)); try { localStorage.setItem('ams_tf', V.tf); } catch {} draw(); }); }
function setHint() {
  const live = !host.hidden, h = $('hint'); if (!h) return;
  const t = live ? `по-ярко = повече ${unit()} в книгата · ◆ отблъскване · □ поглъщане · ● станали ликвидации в $ (червено: лонгове, зелено: шортове) · ленти вдясно = къде ще изгорят позиции, ако цената стигне дотам (оценка) · колелце = време · влачи скалата вдясно = цена · влачи = мести` + (D !== DB ? ' · за този инструмент записът върви, докато страницата е отворена' : (window.ams && window.ams.isFx && window.ams.isFx() ? ' · книгата е на BTCUSDT.P: за валутните двойки няма книга' : '') + (LOCAL || (window.AMS_CLOUD && !DB.cloudFail) ? '' : ' · на сайта книгата се трупа, докато страницата е отворена')) : ''; if (h.dataset.raw !== t) { h.dataset.raw = t; h.textContent = t; } h.hidden = !live;
}
const setView = v => {
  const live = v === 'live', tv = v === 'tv', fr = $('tvframe'); if (live && !window.AMS_CLOUD) ensureRec();
  if (fr) { fr.hidden = !tv; if (tv && !fr.src) fr.src = 'tv.html'; }
  for (const t of document.querySelectorAll('.tab[data-v]')) { t.classList.toggle('on', t.dataset.v === v); t.setAttribute('aria-selected', t.dataset.v === v); }
  $('chart').hidden = live || tv; host.hidden = !live; $('botbar').hidden = live || tv; $('livebar').hidden = !live; $('livestat').hidden = !live; renderKeys();
  setHint();
  try { localStorage.setItem('ams_view', v); } catch {} draw();
};
for (const t of document.querySelectorAll('.tab[data-v]')) t.addEventListener('click', () => setView(t.dataset.v));
setView((() => { try { return localStorage.getItem('ams_view') || 'bot'; } catch { return 'bot'; } })());
window.amsLive = { draw, data: DB, get view() { return D; }, get x() { return RX; } };   // data = bitcoin, always; view and x = the contract on screen
if (location.protocol.startsWith('http')) { let busy = false; const once = async () => { if (busy) return; busy = true; try { await pull(); } finally { busy = false; } }; once(); setInterval(once, 1000); } else { D.ok = false; }
}
