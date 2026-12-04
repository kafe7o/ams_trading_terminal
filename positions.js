// AMS терминал - твоите позиции на 4h графиката, като "Long/Short Position" в TradingView.
// Бутон Лонг/Шорт -> клик на графиката. Влачиш линиите за вход, стоп и цел, тялото (местиш всичко) и десния ръб (дължина).
// Лотът се смята от риска на стъпката ти (2800 / 5600 / 9200 $). Пазят се в този браузър.
{
const $ = id => document.getElementById(id);
const A = () => window.ams, f = (n, d = 0) => A().fmt(n, d);
const KEY = 'ams_pos';
// they belong to the contract they were made on: BTC's stay under the old key, the others in one map
const KEYX = KEY + '_x'; let csym = (window.ams && window.ams.sym) || 'BTCUSDT';
const loadFor = s => { try { return s === 'BTCUSDT' ? JSON.parse(localStorage.getItem(KEY) || '[]') : (JSON.parse(localStorage.getItem(KEYX) || '{}')[s] || []); } catch { return []; } };
let P = loadFor(csym);
let mode = null, sel = null, drag = null, hover = null, hovId = null;   // like TradingView: texts only when selected or under the mouse
const save = () => { try { if (csym === 'BTCUSDT') localStorage.setItem(KEY, JSON.stringify(P)); else { const m = JSON.parse(localStorage.getItem(KEYX) || '{}'); if (P.length) m[csym] = P; else delete m[csym]; localStorage.setItem(KEYX, JSON.stringify(m)); } } catch {} };
addEventListener('ams-sym', e => { csym = e.detail; P = loadFor(csym); setSel(null); if (A() && A().redraw) A().redraw(); });
const ts = () => A().chart.timeScale();
const idxOf = t => { const X = A().ovX; if (!X) return null; let lo = 0, hi = X.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (X[m].t < t) lo = m + 1; else hi = m; } return lo; };
const riskNow = () => A().CFG.risk[A().myStep()];

function geom(p) {   // pixel box of a position
  const i = idxOf(p.t); if (i == null) return null;
  const x0 = ts().logicalToCoordinate(i), x1 = ts().logicalToCoordinate(i + p.w), c = A().candles;
  const yE = c.priceToCoordinate(p.e), yS = c.priceToCoordinate(p.sl), yT = c.priceToCoordinate(p.tp);
  if ([x0, x1, yE, yS, yT].some(v => v == null)) return null;
  return { i, x0, x1, yE, yS, yT };
}
function outcome(p, i) {   // did price reach the target or the stop first after the entry candle? (both in one candle = stop)
  const X = A().ovX, long = p.side === 'long';
  for (let j = i + 1; j < Math.min(X.length, i + 1 + p.w); j++) {
    const hs = long ? X[j].l <= p.sl : X[j].h >= p.sl, ht = long ? X[j].h >= p.tp : X[j].l <= p.tp;
    if (hs) return { k: 'stop', j, px: p.sl }; if (ht) return { k: 'target', j, px: p.tp };
  }
  return null;
}
let PW = 0;   // pane width, so labels never leave the chart
function label(g, x, y, text, bg, fg = '#0a0a0a', alt) {
  g.font = '600 11px JetBrains Mono, Consolas, monospace'; let w = g.measureText(text).width + 12;
  if (alt && w > PW - 8) { text = alt; w = g.measureText(text).width + 12; }   // on a narrow screen the short version, so nothing runs off the chart x = Math.max(w / 2 + 4, Math.min(PW - w / 2 - 4, x));
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - 10, w, 20, 4) : g.rect(x - w / 2, y - 10, w, 20); g.fill();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5);
}
// the bar of a selected drawing/position never covers what it belongs to: when that reaches the top of the chart, the bar goes to the bottom
window.amsBarPlace = (bar, y0, y1, H) => { if (bar.hidden) return; const bh = bar.offsetHeight || 34, top = 10, low = H - bh - 10;
  const t = Math.min(y0, y1) < top + bh + 10 && Math.max(y0, y1) < low - 10 ? low : top; if (bar._t !== t) { bar._t = t; bar.style.top = t + 'px'; } };
window.amsPosPaint = (g, W, H) => {
  if (!A() || !A().ovX) return;
  const risk = riskNow(), mark = A().mark; PW = W;
  for (const p of P) {
    const q = geom(p); if (!q) continue;
    const { x0, yE, yS, yT } = q, x1 = Math.min(q.x1, W - 2), long = p.side === 'long', d = Math.abs(p.e - p.sl), lot = risk / d, rr = Math.abs(p.tp - p.e) / d, on = sel === p.id;
    if (x1 < 0 || x0 > W) continue;
    g.save(); g.textBaseline = 'middle';
    g.fillStyle = 'rgba(14,203,129,.17)'; g.fillRect(x0, Math.min(yE, yT), x1 - x0, Math.abs(yT - yE));
    g.fillStyle = 'rgba(246,70,93,.17)'; g.fillRect(x0, Math.min(yE, yS), x1 - x0, Math.abs(yS - yE));
    g.lineWidth = on ? 1.5 : 1;
    for (const [y, c] of [[yT, '#0ecb81'], [yS, '#f6465d'], [yE, amsC('body')]]) { g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
    const o = outcome(p, q.i);
    if (o) {   // played out: path from entry to the exit
      const xe = ts().logicalToCoordinate(o.j), ye = A().candles.priceToCoordinate(o.px);
      if (xe != null && ye != null) { g.setLineDash([4, 3]); g.strokeStyle = o.k === 'target' ? '#0ecb81' : '#f6465d'; g.beginPath(); g.moveTo(x0, yE); g.lineTo(xe, ye); g.stroke(); g.setLineDash([]); }
    }
    if (drag && drag.p.id === p.id) {   // while dragging: no number boxes, just a grey dashed guide through what you hold
      const gy = drag.part === 'tp' ? yT : drag.part === 'sl' ? yS : yE, gx = drag.part === 'w' ? x1 : drag.m ? drag.m.x : x0, gp = drag.part === 'tp' ? p.tp : drag.part === 'sl' ? p.sl : p.e;
      g.strokeStyle = amsA('body', .75); g.lineWidth = 1; g.setLineDash([5, 4]);
      if (drag.part !== 'w') { g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); }
      if (drag.part === 'move' || drag.part === 'w') { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke(); }
      g.setLineDash([]);
      if (drag.part !== 'w') { g.font = '600 10.5px JetBrains Mono, Consolas, monospace'; const t = f(gp), w = g.measureText(t).width + 10; g.fillStyle = '#5d6068'; g.fillRect(W - w - 2, gy - 9, w, 18); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(t, W - w + 3, gy + 0.5); }
      g.fillStyle = amsC('acc'); for (const y of [yT, yE, yS]) g.fillRect(x0 - 4, y - 4, 8, 8);
      g.restore(); continue;
    }
    if (!on && hovId !== p.id) { g.restore(); continue; }
    const cx = (x0 + x1) / 2, pctT = (p.tp / p.e - 1) * 100, pctS = (p.sl / p.e - 1) * 100;
    label(g, cx, long ? yT - 14 : yT + 14, `Цел ${f(p.tp)} (${pctT >= 0 ? '+' : ''}${f(pctT, 2)}%) · +${f(risk * rr)} $`, '#0ecb81', undefined, `Цел ${f(p.tp)} · +${f(risk * rr)} $`);
    label(g, cx, long ? yS + 14 : yS - 14, `Стоп ${f(p.sl)} (${pctS >= 0 ? '+' : ''}${f(pctS, 2)}%) · −${f(risk)} $`, '#f6465d', '#fff', `Стоп ${f(p.sl)} · −${f(risk)} $`);
    let mid = `${long ? 'ЛОНГ' : 'ШОРТ'} ${f(p.e)} · ${f(lot, 2)} BTC · R:R ${f(rr, 2)}`, short = `${long ? 'ЛОНГ' : 'ШОРТ'} ${f(p.e)} · R:R ${f(rr, 2)}`;
    if (o) short += o.k === 'target' ? ' · ЦЕЛ ✓' : ' · СТОП ✗';
    if (o) mid += o.k === 'target' ? ` · ЦЕЛ ✓ +${f(risk * rr)} $` : ` · СТОП ✗ −${f(risk)} $`;
    else if (q.i + p.w < A().ovX.length - 1) mid += ' · не стигна нито цел, нито стоп';
    else if (mark) { const pl = (long ? mark - p.e : p.e - mark) * lot; mid += ` · сега ${pl >= 0 ? '+' : '−'}${f(Math.abs(pl))} $`; }
    label(g, cx, yE, mid, on ? amsC('acc') : amsA('ink', .92), on ? amsC('onacc') : amsC('bg'), short);
    if (on) {   // handles
      window.amsBarPlace(pbar, Math.min(yT, yS, yE), Math.max(yT, yS, yE), H);
      g.fillStyle = amsC('acc'); for (const y of [yT, yE, yS]) g.fillRect(x0 - 4, y - 4, 8, 8);
      g.fillRect(x1 - 3, Math.min(yT, yS) + Math.abs(yT - yS) / 2 - 8, 6, 16);
    }
    g.restore();
  }
};

// ---------- mouse: place, select, drag ----------
const host = $('chart');
// like TradingView: a selected position gets a small bar on top - reverse it (long <-> short) or delete it
const pbar = document.createElement('div'); pbar.className = 'drawsel possel'; pbar.hidden = true;
pbar.innerHTML = '<button type="button" class="dsw" data-rev title="Обърни: лонг ↔ шорт">Обърни</button><button type="button" data-del title="Изтрий (Delete)" aria-label="Изтрий позицията">✕ Изтрий</button>';
host.appendChild(pbar); for (const ev of ['pointerdown', 'mousedown', 'wheel', 'dblclick']) pbar.addEventListener(ev, e => e.stopPropagation());
function setSel(v) { sel = v; pbar.hidden = !P.some(p => p.id === sel); if (v && window.amsDrawDeselect) window.amsDrawDeselect(); }
window.amsPosDeselect = () => { if (sel) { setSel(null); A() && A().redraw(); } };
window.amsPosMode = () => mode;
pbar.addEventListener('click', e => { const p = P.find(x => x.id === sel); if (!p) return; e.stopPropagation();
  if (e.target.closest('[data-del]')) { P = P.filter(x => x.id !== sel); setSel(null); }
  else if (e.target.closest('[data-rev]')) { p.side = p.side === 'long' ? 'short' : 'long'; p.sl = 2 * p.e - p.sl; p.tp = 2 * p.e - p.tp; }   // the levels flip around the entry
  save(); A().redraw(); });
const pt = e => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
let finger = false;   // a finger gets a bigger grab area, like in TradingView's app
function hit(m) {
  const k = finger ? 2.4 : 1;
  for (const p of [...P].reverse()) {
    const q = geom(p); if (!q) continue;
    const top = Math.min(q.yT, q.yS), bot = Math.max(q.yT, q.yS), inX = m.x >= q.x0 - 6 * k && m.x <= q.x1 + 6 * k;
    if (!inX || m.y < top - 8 * k || m.y > bot + 8 * k) continue;
    if (Math.abs(m.x - q.x1) <= 7 * k) return { p, part: 'w' };
    if (Math.abs(m.y - q.yT) <= 6 * k) return { p, part: 'tp' };
    if (Math.abs(m.y - q.yS) <= 6 * k) return { p, part: 'sl' };
    if (Math.abs(m.y - q.yE) <= 6 * k) return { p, part: 'e' };
    return { p, part: 'move' };
  }
  return null;
}
const lock = on => A().chart.applyOptions({ handleScroll: !on, handleScale: !on });
const block = e => { e.stopPropagation(); e.preventDefault(); };
host.addEventListener('pointerdown', e => {
  if (!A() || !A().ovX || pbar.contains(e.target)) return;
  finger = e.pointerType === 'touch'; const m = pt(e);
  if (mode) {   // place a new position where you clicked
    const X = A().ovX, L = A().bot && A().bot.res.last, atr = (L && L.atr) || 1000;
    const i = Math.max(0, Math.min(X.length - 1, Math.round(ts().coordinateToLogical(m.x)))), e0 = A().candles.coordinateToPrice(m.y);
    if (e0 == null) return;
    const d = 1.75 * atr, long = mode === 'long', p = { id: Date.now(), side: mode, t: X[i].t, w: 20, e: Math.round(e0), sl: Math.round(long ? e0 - d : e0 + d), tp: Math.round(long ? e0 + 2 * d : e0 - 2 * d) };
    P.push(p); setMode(null); setSel(p.id); save(); A().redraw(); block(e); return;
  }
  const h = hit(m);
  if (!h) { if (sel) { setSel(null); A().redraw(); } return; }
  setSel(h.p.id); drag = { ...h, m0: m, p0: { ...h.p }, i0: idxOf(h.p.t) }; lock(true); host.setPointerCapture(e.pointerId); A().redraw(); block(e);
}, true);
host.addEventListener('pointerleave', () => { if (hovId && !drag) { hovId = null; A() && A().redraw(); } });
host.addEventListener('pointermove', e => {
  if (!A() || !A().ovX) return;
  const m = pt(e);
  if (!drag) { const h = mode ? null : hit(m), hid = h ? h.p.id : null; if (hid !== hovId) { hovId = hid; A().redraw(); } const c = mode ? 'crosshair' : !h ? '' : h.part === 'w' ? 'ew-resize' : h.part === 'move' ? 'move' : 'ns-resize'; if (c !== hover) { host.style.cursor = c; hover = c; } return; }
  drag.m = m;
  const c = A().candles, p = drag.p, price = c.coordinateToPrice(m.y), p0 = drag.p0; if (price == null) return;
  const dP = price - c.coordinateToPrice(drag.m0.y), long = p.side === 'long';
  if (drag.part === 'tp') p.tp = Math.round(long ? Math.max(p.e + 1, price) : Math.min(p.e - 1, price));
  if (drag.part === 'sl') p.sl = Math.round(long ? Math.min(p.e - 1, price) : Math.max(p.e + 1, price));
  if (drag.part === 'e') p.e = Math.round(long ? Math.min(p.tp - 1, Math.max(p.sl + 1, price)) : Math.max(p.tp + 1, Math.min(p.sl - 1, price)));
  if (drag.part === 'move') {
    const X = A().ovX, di = Math.round(ts().coordinateToLogical(m.x) - ts().coordinateToLogical(drag.m0.x)), ni = Math.max(0, Math.min(X.length - 1, drag.i0 + di));
    p.t = X[ni].t; p.e = Math.round(p0.e + dP); p.sl = Math.round(p0.sl + dP); p.tp = Math.round(p0.tp + dP);
  }
  if (drag.part === 'w') p.w = Math.max(2, Math.round(ts().coordinateToLogical(m.x)) - drag.i0);
  A().redraw(); block(e);
}, true);
const end = e => { if (!drag) return; drag = null; lock(false); save(); A().redraw(); };
host.addEventListener('pointerup', end, true); host.addEventListener('pointercancel', end, true);
document.addEventListener('keydown', e => {
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { P = P.filter(p => p.id !== sel); setSel(null); save(); A().redraw(); }
  if (e.key === 'Escape') { setMode(null); setSel(null); A().redraw(); }
});

// ---------- buttons ----------
function setMode(m) {
  mode = m; host.style.cursor = m ? 'crosshair' : '';
  for (const b of document.querySelectorAll('.pbtn[data-m]')) b.classList.toggle('on', b.dataset.m === m);
  $('poshint').textContent = m && !matchMedia('(pointer:coarse)').matches ? `Кликни на графиката, където е входът за ${m === 'long' ? 'лонга' : 'шорта'}. Esc = откажи.` : '';   // on a phone the crosshair shows its own hint
}
for (const b of document.querySelectorAll('.pbtn[data-m]')) b.addEventListener('click', () => setMode(mode === b.dataset.m ? null : b.dataset.m));
$('posdel').addEventListener('click', () => { if (sel) P = P.filter(p => p.id !== sel); else if (P.length && confirmClear()) P = []; setSel(null); save(); setMode(null); A().redraw(); });
function confirmClear() { const b = $('posdel'); if (b.dataset.arm) { delete b.dataset.arm; b.textContent = 'Изтрий'; return true; } b.dataset.arm = '1'; b.textContent = 'Пак за всички'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Изтрий'; }, 3000); return false; }
setInterval(() => { if (P.length) A().redraw(); }, 5000);   // live P&L
setMode(null);
}
