// AMS терминал - рисуване върху графиката като в TradingView: лента с групи и подменюта (линии, Фибоначи, фигури,
// измерване, четка и форми, текст, иконки), линийка, лупа, магнит, заключване, скриване. Точките се пазят като време + цена,
// така че рисунките стоят на 1h, 4h и 1D. Пазят се в този браузър.
{
const $ = id => document.getElementById(id);
const A = () => window.ams;
const KEY = 'ams_draw', OPT = 'ams_draw_opts', COLORS = ['#ff7a17', '#2196F3', '#0ecb81', '#f6465d', '#e8e9eb', '#ffd23f', '#b388ff'];
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618], FIBX = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
const FIBC = ['#9598a1', '#f6465d', '#ff9800', '#4caf50', '#0ecb81', '#00bcd4', '#9598a1', '#2196F3'];
const EMO = ['🚀', '🔥', '✅', '❌', '⚠️', '🎯', '💰', '📌', '⭐', '👍', '👎', '😀', '😱', '🤔', '💀', '🐂', '🐻', '🟢', '🔴', '⏰'];
const S = (d, x = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${x}/>`;
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="1.8" fill="currentColor"/>`;
// key: [name, points (-1 = freehand), icon]
const T = {
  cross: ['Кръстче', 0, S('M10 2v16M2 10h16')],
  arrow: ['Стрелка (без кръстче)', 0, '<path d="M5 3l11 6.5-4.6 1.3L9 15.5z" fill="currentColor"/>'],
  trend: ['Тренд линия', 2, S('M4 16L16 4') + dot(4, 16) + dot(16, 4)],
  ray: ['Лъч', 2, S('M4 16L18 2') + dot(4, 16) + dot(10, 10)],
  ext: ['Разширена линия', 2, S('M1 19L19 1') + dot(7, 13) + dot(13, 7)],
  info: ['Инфо линия', 2, S('M3 17L14 6') + dot(3, 17) + dot(14, 6) + S('M12 13h6v4h-6z')],
  arrowline: ['Линия със стрелка', 2, S('M4 16L16 4M10 4h6v6')],
  hline: ['Хоризонтална линия', 1, S('M2 10h16') + dot(10, 10)],
  hray: ['Хоризонтален лъч', 1, S('M6 10h12') + dot(6, 10)],
  vline: ['Вертикална линия', 1, S('M10 2v16') + dot(10, 10)],
  crossline: ['Кръстосана линия', 1, S('M10 2v16M2 10h16') + dot(10, 10)],
  channel: ['Паралелен канал', 3, S('M2 13L13 3M7 17L18 7') + dot(2, 13) + dot(13, 3) + dot(18, 7)],
  fib: ['Фибоначи корекция', 2, S('M3 4h14M3 8h14M3 12h14M3 16h14') + dot(3, 16) + dot(17, 4)],
  fibext: ['Фибоначи разширение', 3, S('M3 15l5-9 4 5M10 4h8M10 8h8M10 12h8')],
  pitch: ['Вила на Андрюс', 3, S('M2 10l16-5M7 15l11-4M7 5l11-3M2 10l5 5M2 10l5-5')],
  xabcd: ['XABCD фигура', 5, S('M2 15L6 4l4 8 4-6 4 10') + S('M2 15L10 12', ' stroke-dasharray="2 2"')],
  abcd: ['ABCD фигура', 4, S('M2 16L8 5l4 6 6-8')],
  hs: ['Глава и рамене', 7, S('M1 15l3-5 3 4 3-10 3 10 3-4 3 5') + S('M2 14h16', ' stroke-dasharray="2 2"')],
  elliott: ['Вълни на Елиът (1-5)', 6, S('M2 17l4-7 3 3 4-10 2 4 3-5')],
  long: ['Лонг позиция', 0, '<rect x="3" y="3" width="14" height="7" fill="#0ecb81" opacity=".55"/><rect x="3" y="10" width="14" height="6" fill="#f6465d" opacity=".55"/>'],
  short: ['Шорт позиция', 0, '<rect x="3" y="3" width="14" height="6" fill="#f6465d" opacity=".55"/><rect x="3" y="9" width="14" height="8" fill="#0ecb81" opacity=".55"/>'],
  prange: ['Ценови диапазон', 2, S('M3 3h14M3 17h14M10 4v12M7.5 6.5L10 4l2.5 2.5')],
  drange: ['Диапазон по време', 2, S('M3 3v14M17 3v14M4 10h12M13.5 7.5L16 10l-2.5 2.5')],
  dprange: ['Диапазон цена и време', 2, S('M3 3h14v14H3zM10 6v8M6 10h8')],
  brush: ['Четка', -1, S('M3 16c2-1 2-4 5-4s2-6 5-8l3 2c-2 3-4 3-5 6s-5 5-8 4z')],
  marker: ['Маркер (полупрозрачен)', -1, '<path d="M3 14c4-1 8-8 14-10" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".55"/>'],
  rect: ['Правоъгълник', 2, '<rect x="3.5" y="5.5" width="13" height="9" fill="none" stroke="currentColor" stroke-width="1.5"/>'],
  ellipse: ['Елипса', 2, '<ellipse cx="10" cy="10" rx="7.5" ry="5" fill="none" stroke="currentColor" stroke-width="1.5"/>'],
  tri: ['Триъгълник', 3, S('M10 3l7 13H3z')],
  arrowup: ['Стрелка нагоре', 1, '<path d="M10 3l6 7h-3.5v7h-5v-7H4z" fill="currentColor"/>'],
  arrowdown: ['Стрелка надолу', 1, '<path d="M10 17l6-7h-3.5V3h-5v7H4z" fill="currentColor"/>'],
  text: ['Текст', 1, S('M4 4h12M10 4v12')],
  note: ['Бележка в рамка', 1, S('M3 3h14v10H9l-4 4v-4H3z')],
  plabel: ['Етикет с цена', 1, S('M3 6h11l3 4-3 4H3z') + dot(7, 10)],
  emoji: ['Иконки', 1, '<circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' + dot(7.5, 8) + dot(12.5, 8) + S('M6.8 12c1.8 2 4.6 2 6.4 0')],
  ruler: ['Линийка: колко се е движило (кликни 2 пъти)', 2, S('M3 14L14 3l3 3L6 17zM6 11l1.5 1.5M8.5 8.5l1.5 1.5M11 6l1.5 1.5')],
  zoom: ['Лупа: оградиш част и тя се уголемява', 2, '<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' + S('M12.5 12.5L17 17M6 8.5h5M8.5 6v5')],
};
const GROUPS = [['cur', ['cross', 'arrow']], ['line', ['trend', 'ray', 'ext', 'info', 'arrowline', 'hline', 'hray', 'vline', 'crossline', 'channel']],
  ['fib', ['fib', 'fibext', 'pitch']], ['pat', ['xabcd', 'abcd', 'hs', 'elliott']], ['meas', ['long', 'short', 'prange', 'drange', 'dprange']],
  ['shape', ['brush', 'marker', 'rect', 'ellipse', 'tri', 'arrowup', 'arrowdown']], ['txt', ['text', 'note', 'plabel']], ['emo', ['emoji']]];
const GNAME = { cur: 'Курсори', line: 'Линии', fib: 'Фибоначи и вили', pat: 'Фигури', meas: 'Позиции и измерване', shape: 'Четка и форми', txt: 'Текст', emo: 'Иконки' };
const KEYS = { t: 'trend', h: 'hline', j: 'hray', v: 'vline', c: 'crossline', f: 'fib', r: 'rect' };   // Alt + буква, като в TradingView
const DEFC = { prange: '#2196F3', drange: '#2196F3', dprange: '#2196F3', arrowup: '#0ecb81', arrowdown: '#f6465d', text: '#e8e9eb', emoji: '#e8e9eb', marker: '#ffd23f', plabel: '#2196F3' };
const SEL0 = { arrow: 0 }, TXT = new Set(['text', 'note']);

// they belong to the contract they were made on: BTC's stay under the old key, the others in one map
const KEYX = KEY + '_x'; let csym = (window.ams && window.ams.sym) || 'BTCUSDT';
const loadFor = s => { try { return s === 'BTCUSDT' ? JSON.parse(localStorage.getItem(KEY) || '[]') : (JSON.parse(localStorage.getItem(KEYX) || '{}')[s] || []); } catch { return []; } };
let D = loadFor(csym);
let O = (() => { try { return { magnet: false, stay: false, lock: false, hide: false, ...JSON.parse(localStorage.getItem(OPT) || '{}') }; } catch { return { magnet: false, stay: false, lock: false, hide: false }; } })();
let tool = 'cross', pointer = O.pointer || 'cross', emo = O.emo || '🚀', draft = null, free = null, ruler = null, sel = null, drag = null, hov = null, cur = '', undo = [];
const last = Object.fromEntries(GROUPS.map(([g, l]) => [g, (O.last || {})[g] && l.includes(O.last[g]) ? O.last[g] : l[0]]));
const save = () => { try { if (csym === 'BTCUSDT') localStorage.setItem(KEY, JSON.stringify(D)); else { const m = JSON.parse(localStorage.getItem(KEYX) || '{}'); if (D.length) m[csym] = D; else delete m[csym]; localStorage.setItem(KEYX, JSON.stringify(m)); } } catch {} };
const saveO = () => { try { localStorage.setItem(OPT, JSON.stringify({ ...O, pointer, emo, last })); } catch {} };
const snap = () => { undo.push(JSON.stringify(D)); if (undo.length > 60) undo.shift(); };
const host = $('chart');
const isPointer = k => k === 'cross' || k === 'arrow';

// ---------- time/price <-> pixels (a time between bars is placed proportionally, so drawings survive a timeframe switch) ----------
const ts = () => A().chart.timeScale(), C = () => A().candles;
const barMs = () => ({ '1h': 3600e3, '4h': 4 * 3600e3, '1d': 864e5 })[A().tf] || 4 * 3600e3;
function logicalOf(t) {
  const X = A().ovX; if (!X || !X.length) return null; const n = X.length, ms = barMs();
  if (t >= X[n - 1].t) return n - 1 + (t - X[n - 1].t) / ms;
  if (t <= X[0].t) return (t - X[0].t) / ms;
  let lo = 0, hi = n - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (X[m].t <= t) lo = m; else hi = m; }
  return lo + (t - X[lo].t) / (X[hi].t - X[lo].t);
}
function timeOf(lg) {
  const X = A().ovX, n = X.length, ms = barMs(); if (lg >= n - 1) return X[n - 1].t + (lg - (n - 1)) * ms; if (lg <= 0) return X[0].t + lg * ms;
  const i = Math.floor(lg); return X[i].t + (lg - i) * (X[i + 1].t - X[i].t);
}
const px = q => { const lg = logicalOf(q.t); if (lg == null) return null; const x = ts().logicalToCoordinate(lg), y = C().priceToCoordinate(q.p); return x == null || y == null ? null : { x, y }; };
function toPt(m, fine) {
  const lg = ts().coordinateToLogical(m.x); let p = C().coordinateToPrice(m.y); if (lg == null || p == null) return null;
  const i = Math.round(lg), X = A().ovX;
  if (O.magnet && !fine && X[i]) {   // магнит: хваща най-близката от отваряне / връх / дъно / затваряне
    let best = null, bd = 28; for (const v of [X[i].o, X[i].h, X[i].l, X[i].c]) { if (v == null) continue; const y = C().priceToCoordinate(v); if (y != null && Math.abs(y - m.y) < bd) { bd = Math.abs(y - m.y); best = v; } }
    if (best != null) p = best;
  }
  return { t: timeOf(fine ? lg : i), p };
}

// ---------- painting helpers ----------
const fmtP = p => A().fmt(p, 0), MONO = 'JetBrains Mono, Consolas, monospace', SANS = 'Inter, system-ui, sans-serif';
const mctx = document.createElement('canvas').getContext('2d');
function extend(a, b, both) { const k = 4000 / Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y)), e = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; return both ? [{ x: a.x - (b.x - a.x) * k, y: a.y - (b.y - a.y) * k }, e] : [a, e]; }
const line = (g, a, b) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); };
function head(g, a, b, s = 10) { const an = Math.atan2(b.y - a.y, b.x - a.x); g.beginPath(); g.moveTo(b.x - s * Math.cos(an - 0.45), b.y - s * Math.sin(an - 0.45)); g.lineTo(b.x, b.y); g.lineTo(b.x - s * Math.cos(an + 0.45), b.y - s * Math.sin(an + 0.45)); g.stroke(); }
function tag(g, x, y, text, color) { g.font = `600 10.5px ${MONO}`; const w = g.measureText(text).width + 10; g.fillStyle = color; g.fillRect(x, y - 9, w, 18); g.fillStyle = '#0a0a0a'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x + 5, y + 0.5); }
function label(g, cx, y, lines, bg, up) {   // centred box with one or more lines; up = box sits above y
  g.font = `600 11px ${MONO}`; const w = Math.max(...lines.map(s => g.measureText(s).width)) + 14, h = lines.length * 15 + 8, top = up ? y - h : y;
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(cx - w / 2, top, w, h, 4) : g.rect(cx - w / 2, top, w, h); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'top'; lines.forEach((s, i) => g.fillText(s, cx, top + 5 + i * 15)); g.textAlign = 'left';
  return { x: cx - w / 2, y: top, w, h };
}
const dur = ms => { const a = Math.abs(ms), d = Math.floor(a / 864e5), h = Math.round((a % 864e5) / 3600e3); return d ? `${d}д ${h}ч` : `${h}ч`; };
function moveText(d) { const [p0, p1] = d.pts, dp = p1.p - p0.p, l0 = logicalOf(p0.t), l1 = logicalOf(p1.t), n = Math.round(l1 - l0);
  return { price: `${dp >= 0 ? '+' : '−'}${fmtP(Math.abs(dp))} (${dp >= 0 ? '+' : '−'}${Math.abs(dp / p0.p * 100).toFixed(2).replace('.', window.amsDec || ',')}%)`, time: `${Math.abs(n)} свещи · ${dur(p1.t - p0.t)}`, up: dp >= 0 }; }
const isHigh = (P, i) => { const a = P[i - 1] || P[i + 1], b = P[i + 1] || P[i - 1]; return P[i].y <= Math.min(a.y, b.y); };
const PATL = { xabcd: ['X', 'A', 'B', 'C', 'D'], abcd: ['A', 'B', 'C', 'D'], hs: ['', 'Л. рамо', '', 'Глава', '', 'Д. рамо', ''], elliott: ['0', '1', '2', '3', '4', '5'] };
function textBox(d, a) {
  if (d.type === 'emoji') return { x: a.x - 13, y: a.y - 13, w: 26, h: 26 };
  if (d.type === 'plabel') { mctx.font = `600 11px ${MONO}`; const w = mctx.measureText(fmtP(d.pts[0].p)).width + 14; return { x: a.x - w / 2, y: a.y - 30, w, h: 22 }; }
  mctx.font = `600 13px ${SANS}`; const w = mctx.measureText(d.text || '').width;
  return d.type === 'note' ? { x: a.x, y: a.y - 14, w: w + 16, h: 28 } : { x: a.x - 4, y: a.y - 11, w: w + 8, h: 22 };
}

function paintOne(g, d, W, H, on) {
  const P = d.pts.map(px); if (P.some(v => !v)) return;
  const col = /^#(e8e9eb|fff|ffffff)$/i.test(d.color) ? amsC('ink') : d.color, lw = (d.w || 1.5) + (on ? 0.5 : 0), [a, b, c] = P;
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw; g.setLineDash(d.dash ? [6, 4] : []); g.globalAlpha = 1; g.textAlign = 'left';
  switch (d.type) {
    case 'trend': line(g, a, b); break;
    case 'ray': line(g, ...extend(a, b)); break;
    case 'ext': line(g, ...extend(a, b, true)); break;
    case 'arrowline': line(g, a, b); g.setLineDash([]); head(g, a, b); break;
    case 'info': { line(g, a, b); const m = moveText(d); label(g, b.x, b.y + (m.up ? -8 : 8), [m.price, m.time], 'rgba(20,22,26,.92)', m.up); break; }
    case 'hline': line(g, { x: 0, y: a.y }, { x: W, y: a.y }); tag(g, W - 84, a.y, fmtP(d.pts[0].p), col); break;
    case 'hray': line(g, a, { x: W, y: a.y }); tag(g, W - 84, a.y, fmtP(d.pts[0].p), col); break;
    case 'vline': line(g, { x: a.x, y: 0 }, { x: a.x, y: H }); break;
    case 'crossline': line(g, { x: 0, y: a.y }, { x: W, y: a.y }); line(g, { x: a.x, y: 0 }, { x: a.x, y: H }); tag(g, W - 84, a.y, fmtP(d.pts[0].p), col); break;
    case 'channel': {
      const dy = c ? c.y - (a.y + (b.y - a.y) * (c.x - a.x) / ((b.x - a.x) || 1e-6)) : 0, a2 = { x: a.x, y: a.y + dy }, b2 = { x: b.x, y: b.y + dy };
      g.globalAlpha = 0.1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(b2.x, b2.y); g.lineTo(a2.x, a2.y); g.closePath(); g.fill(); g.globalAlpha = 1;
      line(g, a, b); line(g, a2, b2); g.setLineDash([4, 4]); g.globalAlpha = 0.6; line(g, { x: a.x, y: a.y + dy / 2 }, { x: b.x, y: b.y + dy / 2 }); g.globalAlpha = 1; break;
    }
    case 'fib': case 'fibext': {
      const ext = d.type === 'fibext', L = ext ? FIBX : FIB, p0 = d.pts[0].p, p1 = d.pts[1].p, base = ext ? (d.pts[2] || d.pts[1]).p : p1;
      const x0 = ext ? (c || b).x : Math.min(a.x, b.x), x1 = Math.max(a.x, b.x, (c || b).x) + 70; g.font = `10.5px ${MONO}`; g.textBaseline = 'bottom'; g.setLineDash([]);
      let py = null;
      L.forEach((f, k) => { const p = ext ? base + (p1 - p0) * f : p1 + (p0 - p1) * f, y = C().priceToCoordinate(p); if (y == null) return; const lc = FIBC[k % FIBC.length];
        if (py != null) { g.globalAlpha = 0.07; g.fillStyle = lc; g.fillRect(x0, Math.min(py, y), x1 - x0, Math.abs(y - py)); }
        g.globalAlpha = 0.9; g.strokeStyle = lc; g.fillStyle = lc; line(g, { x: x0, y }, { x: x1, y }); g.fillText(`${f} (${fmtP(p)})`, x0 + 3, y - 2); py = y; });
      g.globalAlpha = 0.7; g.strokeStyle = col; g.setLineDash([3, 3]); line(g, a, b); if (ext && c) line(g, b, c); g.globalAlpha = 1; break;
    }
    case 'pitch': {
      if (!c) { line(g, a, b); break; }
      const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, dx = m.x - a.x, dy = m.y - a.y, e1 = extend(b, { x: b.x + dx, y: b.y + dy }), e2 = extend(c, { x: c.x + dx, y: c.y + dy });
      g.globalAlpha = 0.08; g.beginPath(); g.moveTo(e1[0].x, e1[0].y); g.lineTo(e1[1].x, e1[1].y); g.lineTo(e2[1].x, e2[1].y); g.lineTo(e2[0].x, e2[0].y); g.closePath(); g.fill(); g.globalAlpha = 1;
      line(g, ...extend(a, m)); line(g, ...e1); line(g, ...e2); g.globalAlpha = 0.6; line(g, b, c); g.globalAlpha = 1; break;
    }
    case 'xabcd': case 'abcd': case 'hs': case 'elliott': {
      if (d.type === 'xabcd') { g.globalAlpha = 0.12; for (const [i, j, k] of [[0, 1, 2], [2, 3, 4]]) if (P[k]) { g.beginPath(); g.moveTo(P[i].x, P[i].y); g.lineTo(P[j].x, P[j].y); g.lineTo(P[k].x, P[k].y); g.closePath(); g.fill(); } g.globalAlpha = 1; }
      g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke();
      const pr = d.pts.map(q => q.p), R = (i, j, k, l) => Math.abs((pr[k] - pr[l]) / ((pr[i] - pr[j]) || 1e-9)).toFixed(3);
      const ratios = d.type === 'xabcd' ? [[0, 2, R(0, 1, 2, 1)], [1, 3, R(1, 2, 3, 2)], [2, 4, R(2, 3, 4, 3)], [0, 4, R(0, 1, 4, 1)]] : d.type === 'abcd' ? [[0, 2, R(0, 1, 2, 1)], [1, 3, R(1, 2, 3, 2)]] : [];
      g.setLineDash([3, 3]); g.font = `10.5px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [i, j, r] of ratios) if (P[j]) { g.globalAlpha = 0.7; line(g, P[i], P[j]); g.globalAlpha = 1; g.fillText(r, (P[i].x + P[j].x) / 2, (P[i].y + P[j].y) / 2 - 7); }
      if (d.type === 'hs' && P[4]) { g.globalAlpha = 0.8; line(g, ...extend(P[2], P[4], true)); g.globalAlpha = 1; }
      g.setLineDash([]); g.font = `600 11.5px ${SANS}`;
      PATL[d.type].forEach((s, i) => { if (!s || !P[i]) return; const hi = isHigh(P, i); g.textBaseline = hi ? 'bottom' : 'top'; g.fillText(s, P[i].x, P[i].y + (hi ? -6 : 6)); });
      g.textAlign = 'left'; break;
    }
    case 'prange': case 'drange': case 'dprange': case 'ruler': {
      const m = moveText(d), rc = d.type === 'ruler' ? (m.up ? '#0ecb81' : '#f6465d') : col, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      g.fillStyle = rc; g.strokeStyle = rc; g.globalAlpha = 0.14; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.setLineDash([]);
      if (d.type !== 'drange') { const mx = (a.x + b.x) / 2; line(g, { x: mx, y: a.y }, { x: mx, y: b.y }); head(g, { x: mx, y: a.y }, { x: mx, y: b.y }, 8); }
      if (d.type !== 'prange') { const my = (a.y + b.y) / 2; line(g, { x: a.x, y: my }, { x: b.x, y: my }); head(g, { x: a.x, y: my }, { x: b.x, y: my }, 8); }
      if (d.type === 'prange') { line(g, { x, y: a.y }, { x: x + w, y: a.y }); line(g, { x, y: b.y }, { x: x + w, y: b.y }); }
      if (d.type === 'drange') { line(g, { x: a.x, y }, { x: a.x, y: y + h }); line(g, { x: b.x, y }, { x: b.x, y: y + h }); }
      const t = d.type === 'prange' ? [m.price] : d.type === 'drange' ? [m.time] : [m.price, m.time], down = b.y > a.y;
      label(g, (a.x + b.x) / 2, down ? y + h + 6 : y - 6, t, rc, !down); break;
    }
    case 'brush': case 'marker': {
      if (d.type === 'marker') { g.globalAlpha = 0.4; g.lineWidth = 10 + (d.w || 1.5) * 2; }
      g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke(); g.globalAlpha = 1; g.lineCap = 'butt'; break;
    }
    case 'rect': { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y); g.globalAlpha = 0.12; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.strokeRect(x + 0.5, y + 0.5, w, h); break; }
    case 'ellipse': { g.beginPath(); g.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, 7); g.globalAlpha = 0.12; g.fill(); g.globalAlpha = 1; g.stroke(); break; }
    case 'tri': { g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.globalAlpha = 0.12; g.fill(); g.globalAlpha = 1; g.stroke(); break; }
    case 'arrowup': case 'arrowdown': {
      const s = d.type === 'arrowup' ? 1 : -1, k = 1 + ((d.w || 1.5) - 1.5) * 0.4; g.setLineDash([]); g.beginPath();
      [[0, 0], [9, 10], [4, 10], [4, 22], [-4, 22], [-4, 10], [-9, 10]].forEach(([dx, dy], i) => { const X = a.x + dx * k, Y = a.y + s * dy * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.closePath(); g.fill(); break;
    }
    case 'text': g.font = `600 13px ${SANS}`; g.textBaseline = 'middle'; g.fillText(d.text || '', a.x, a.y); if (on) { const r = textBox(d, a); g.setLineDash([]); g.lineWidth = 1; g.strokeRect(r.x, r.y, r.w, r.h); } break;
    case 'note': { const r = textBox(d, a); g.setLineDash([]); g.globalAlpha = 0.18; g.fillRect(r.x, r.y, r.w, r.h); g.globalAlpha = 1; g.lineWidth = 1.5; g.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
      g.fillStyle = amsC('ink'); g.font = `600 13px ${SANS}`; g.textBaseline = 'middle'; g.fillText(d.text || '', r.x + 8, a.y); break; }
    case 'plabel': { const r = textBox(d, a); g.setLineDash([]); g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(r.x + r.w, r.y); g.lineTo(r.x + r.w, r.y + r.h); g.lineTo(a.x + 5, r.y + r.h); g.lineTo(a.x, a.y - 2); g.lineTo(a.x - 5, r.y + r.h); g.lineTo(r.x, r.y + r.h); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.font = `600 11px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fmtP(d.pts[0].p), a.x, r.y + r.h / 2 + 0.5); g.textAlign = 'left'; break; }
    case 'emoji': g.font = `22px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d.text || '🚀', a.x, a.y); g.textAlign = 'left'; if (on) { const r = textBox(d, a); g.lineWidth = 1; g.strokeRect(r.x, r.y, r.w, r.h); } break;
    case 'zoom': g.setLineDash([4, 3]); g.lineWidth = 1; g.strokeStyle = amsC('ink'); g.fillStyle = amsC('ink'); g.globalAlpha = 0.08; g.fillRect(Math.min(a.x, b.x), 0, Math.abs(b.x - a.x), H); g.globalAlpha = 1; g.strokeRect(Math.min(a.x, b.x), 0, Math.abs(b.x - a.x), H); break;
  }
  g.setLineDash([]); g.globalAlpha = 1;
  if (on && d.type !== 'brush' && d.type !== 'marker') { g.fillStyle = amsC('bg'); g.strokeStyle = col; g.lineWidth = 1.5; for (const q of P) { g.beginPath(); g.arc(q.x, q.y, 4.5, 0, 7); g.fill(); g.stroke(); } }
}
window.amsDrawPaint = (g, W, H) => {
  if (!A() || !A().ovX) return;
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  if (!O.hide) for (const d of D) paintOne(g, d, W, H, d.id === sel || d.id === hov);
  const sd = sel && D.find(x => x.id === sel); if (sd && window.amsBarPlace) { const ys = sd.pts.map(px).filter(Boolean).map(q => q.y); if (ys.length) window.amsBarPlace(selbar, Math.min(...ys), Math.max(...ys), H); }
  for (const d of [draft, free, ruler]) if (d) paintOne(g, d, W, H, d !== ruler);
  g.restore();
};

// ---------- hit testing ----------
const dist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; let k = L ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L : 0; k = Math.max(0, Math.min(1, k)); return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy); };
const inBox = (m, r, pad = 4) => m.x >= r.x - pad && m.x <= r.x + r.w + pad && m.y >= r.y - pad && m.y <= r.y + r.h + pad;
const box2 = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
const poly = (m, P) => P.some((q, i) => i && dist(m, P[i - 1], q) <= 5);
function near(d, P, m) {
  const [a, b, c] = P;
  switch (d.type) {
    case 'trend': case 'info': case 'arrowline': case 'xabcd': case 'abcd': case 'hs': case 'elliott': case 'brush': return poly(m, P);
    case 'marker': return P.some((q, i) => i && dist(m, P[i - 1], q) <= 9);
    case 'ray': return poly(m, extend(a, b)); case 'ext': return poly(m, extend(a, b, true));
    case 'hline': return Math.abs(m.y - a.y) <= 5; case 'hray': return m.x >= a.x - 5 && Math.abs(m.y - a.y) <= 5;
    case 'vline': return Math.abs(m.x - a.x) <= 5; case 'crossline': return Math.abs(m.y - a.y) <= 5 || Math.abs(m.x - a.x) <= 5;
    case 'channel': { const dy = c.y - (a.y + (b.y - a.y) * (c.x - a.x) / ((b.x - a.x) || 1e-6)); return poly(m, [a, b]) || poly(m, [{ x: a.x, y: a.y + dy }, { x: b.x, y: b.y + dy }]); }
    case 'fib': case 'fibext': { if (poly(m, P)) return true; const ext = d.type === 'fibext', p0 = d.pts[0].p, p1 = d.pts[1].p, base = ext ? d.pts[2].p : p1, x0 = ext ? c.x : Math.min(a.x, b.x), x1 = Math.max(...P.map(q => q.x)) + 70;
      return (ext ? FIBX : FIB).some(f => { const y = C().priceToCoordinate(ext ? base + (p1 - p0) * f : p1 + (p0 - p1) * f); return y != null && Math.abs(m.y - y) <= 4 && m.x >= x0 && m.x <= x1; }); }
    case 'pitch': { const md = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, dx = md.x - a.x, dy = md.y - a.y; return poly(m, extend(a, md)) || poly(m, extend(b, { x: b.x + dx, y: b.y + dy })) || poly(m, extend(c, { x: c.x + dx, y: c.y + dy })); }
    case 'tri': return poly(m, [...P, a]);
    case 'rect': case 'ellipse': case 'prange': case 'drange': case 'dprange': return inBox(m, box2(a, b));
    case 'arrowup': return m.x >= a.x - 10 && m.x <= a.x + 10 && m.y >= a.y - 2 && m.y <= a.y + 26;
    case 'arrowdown': return m.x >= a.x - 10 && m.x <= a.x + 10 && m.y <= a.y + 2 && m.y >= a.y - 26;
    default: return inBox(m, textBox(d, a));
  }
}
function hit(m) {
  if (O.lock || O.hide) return null;
  for (const d of [...D].reverse()) {
    const P = d.pts.map(px); if (P.some(v => !v)) continue;
    if (d.type !== 'brush' && d.type !== 'marker') for (let i = 0; i < P.length; i++) if (Math.hypot(m.x - P[i].x, m.y - P[i].y) <= 7) return { d, part: i };
    if (near(d, P, m)) return { d, part: 'body' };
  }
  return null;
}

// ---------- toolbar (groups with flyouts, like TradingView) ----------
const ico = k => `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${T[k][2]}</svg>`;
const TOG = [['magnet', 'Магнит: точките залепват за отваряне, връх, дъно или затваряне на свещта', S('M5 3v7a5 5 0 0010 0V3h-3.5v7a1.5 1.5 0 01-3 0V3z') + S('M5 6h3.5M11.5 6H15')],
  ['stay', 'Остани в режим на рисуване (след всяка рисунка инструментът остава избран)', S('M4 16l1-4L14 3l3 3-9 9zM12 5l3 3') + S('M3 18h6')],
  ['lock', 'Заключи всички рисунки (не могат да се местят)', S('M5 9h10v8H5zM7 9V6a3 3 0 016 0v3')],
  ['hide', 'Скрий всички рисунки', S('M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z') + '<circle cx="10" cy="10" r="2.2" fill="currentColor"/>']];
const bar = document.createElement('div'); bar.className = 'drawbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Рисуване');
const grpHTML = ([g, list]) => `<div class="dg" data-g="${g}"><button type="button" class="dgb" data-t="${last[g]}" title="${T[last[g]][0]}" aria-label="${T[last[g]][0]}">${g === 'emo' ? `<span class="demo">${emo}</span>` : ico(last[g])}</button>`
  + `<button type="button" class="dgm" data-fly="${g}" title="${GNAME[g]}: още" aria-label="${GNAME[g]}: още" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 6 6" width="9" height="9" aria-hidden="true"><path d="M1 .5l4 2.5-4 2.5z" fill="currentColor"/></svg></button>`
  + `<div class="dfly${g === 'emo' ? ' emo' : ''}" role="menu" aria-label="${GNAME[g]}" hidden><p>${GNAME[g]}</p>`
  + (g === 'emo' ? EMO.map(e => `<button type="button" role="menuitem" data-emo="${e}" aria-label="Иконка ${e}">${e}</button>`).join('')
    : list.map(k => `<button type="button" role="menuitem" data-pick="${k}">${ico(k)}<span>${T[k][0]}</span>${Object.entries(KEYS).find(([, v]) => v === k) ? `<kbd>Alt+${Object.entries(KEYS).find(([, v]) => v === k)[0].toUpperCase()}</kbd>` : ''}</button>`).join('')) + '</div></div>';
bar.innerHTML = '<button type="button" class="dgb drawtoggle" aria-expanded="false" title="Инструменти за рисуване" aria-label="Инструменти за рисуване"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">' + S('M4 16l1-4L14 3l3 3-9 9zM12 5l3 3') + '</svg></button>' + GROUPS.map(grpHTML).join('') + '<hr>'
  + ['ruler', 'zoom'].map(k => `<button type="button" class="dgb" data-t="${k}" title="${T[k][0]}" aria-label="${T[k][0]}">${ico(k)}</button>`).join('')
  + `<button type="button" class="dgb" data-act="zoomout" title="Намали (виж повече свещи)" aria-label="Намали">${'<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' + S('M12.5 12.5L17 17M6 8.5h5') + '</svg>'}</button><hr>`
  + TOG.map(([k, t, s]) => `<button type="button" class="dgb" data-o="${k}" title="${t}" aria-label="${t}" aria-pressed="false"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${s}</svg></button>`).join('')
  + `<button type="button" class="dgb" data-act="clear" title="Изтрий всички рисунки" aria-label="Изтрий всички рисунки"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${S('M5 6h10M8 6V4h4v2M6.5 6l.8 10h5.4l.8-10')}</svg></button>`;
const selbar = document.createElement('div'); selbar.className = 'drawsel'; selbar.hidden = true;
selbar.innerHTML = COLORS.map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-label="Цвят ${c}"></button>`).join('')
  + '<i></i><button type="button" class="dsw" data-w title="Дебелина на линията">1px</button><button type="button" class="dsw" data-dash title="Плътна или пунктир">───</button><button type="button" class="dsw" data-copy title="Копирай рисунката">Копие</button><button type="button" data-del title="Изтрий (Delete)" aria-label="Изтрий рисунката">✕</button>';
const rail = document.getElementById('drawrail');   // like TradingView: the tools stand in their own column left of the chart and never cover the candles
(rail || host).appendChild(bar); host.appendChild(selbar);

const closeFly = () => { for (const f of bar.querySelectorAll('.dfly')) f.hidden = true; for (const b of bar.querySelectorAll('.dgm')) b.setAttribute('aria-expanded', 'false'); };
function paintBar() {
  for (const dg of bar.querySelectorAll('.dg')) { const g = dg.dataset.g, b = dg.querySelector('.dgb'), k = last[g];
    b.dataset.t = k; b.title = b.ariaLabel = T[k][0]; b.innerHTML = g === 'emo' ? `<span class="demo">${emo}</span>` : ico(k);
    b.classList.toggle('on', g === 'cur' ? isPointer(tool) && tool === k : tool === k);
    for (const p of dg.querySelectorAll('[data-pick]')) p.classList.toggle('on', p.dataset.pick === k); }
  for (const b of bar.querySelectorAll('.drawbar > .dgb[data-t]')) b.classList.toggle('on', tool === b.dataset.t);
  for (const b of bar.querySelectorAll('[data-o]')) { b.classList.toggle('on', !!O[b.dataset.o]); b.setAttribute('aria-pressed', String(!!O[b.dataset.o])); }
}
function setTool(k) {
  if (k === 'long' || k === 'short') { const b = document.querySelector(`.pbtn[data-m=${k}]`); if (b) b.click(); k = pointer; }   // позициите си имат свой инструмент
  if (isPointer(k)) { pointer = k; A() && A().chart.applyOptions({ crosshair: { vertLine: { visible: k === 'cross', labelVisible: true }, horzLine: { visible: k === 'cross', labelVisible: true } } }); }
  tool = k; draft = null; free = null;
  const g = GROUPS.find(([, l]) => l.includes(k)); if (g && k !== 'long' && k !== 'short') last[g[0]] = k;
  host.style.cursor = isPointer(tool) ? '' : 'crosshair'; host.style.touchAction = isPointer(tool) ? '' : 'none'; saveO(); paintBar(); A() && A().redraw();
}
const done1 = () => setTool(O.stay ? tool : pointer);
bar.addEventListener('click', e => {
  e.stopPropagation();
  const tg = e.target.closest('.drawtoggle'); if (tg) { const o = bar.classList.toggle('open'); tg.setAttribute('aria-expanded', String(o)); tg.classList.toggle('on', o); closeFly(); return; }
  const fl = e.target.closest('[data-fly]');
  if (fl) { const f = fl.parentElement.querySelector('.dfly'), open = f.hidden; closeFly(); f.hidden = !open; fl.setAttribute('aria-expanded', String(open));
    if (open) { f.style.top = '0px'; const r = f.getBoundingClientRect(), hr = host.getBoundingClientRect(); if (r.bottom > hr.bottom - 6) f.style.top = (hr.bottom - 6 - r.bottom) + 'px'; } return; }
  const pk = e.target.closest('[data-pick]'); if (pk) { closeFly(); setTool(pk.dataset.pick); return; }
  const em = e.target.closest('[data-emo]'); if (em) { emo = em.dataset.emo; closeFly(); setTool('emoji'); return; }
  const o = e.target.closest('[data-o]'); if (o) { O[o.dataset.o] = !O[o.dataset.o]; if (O.lock || O.hide) { sel = null; showSel(); } saveO(); paintBar(); A().redraw(); return; }
  const act = e.target.closest('[data-act]');
  if (act && act.dataset.act === 'zoomout') { const r = ts().getVisibleLogicalRange(); if (r) { const c = (r.from + r.to) / 2, w = r.to - r.from; ts().setVisibleLogicalRange({ from: c - w, to: c + w }); } return; }
  if (act && act.dataset.act === 'clear') { if (D.length && confirmClear(act)) { snap(); D = []; sel = null; save(); showSel(); A().redraw(); } return; }
  const b = e.target.closest('[data-t]'); if (!b) return; closeFly();
  setTool(tool === b.dataset.t && !isPointer(b.dataset.t) ? pointer : b.dataset.t);
});
function confirmClear(b) { if (b.dataset.arm) { delete b.dataset.arm; b.classList.remove('arm'); return true; } b.dataset.arm = '1'; b.classList.add('arm'); b.title = 'Натисни пак, за да изтриеш всички'; setTimeout(() => { delete b.dataset.arm; b.classList.remove('arm'); b.title = 'Изтрий всички рисунки'; }, 3000); return false; }
selbar.addEventListener('click', e => { const d = D.find(x => x.id === sel); if (!d) return; e.stopPropagation(); snap();
  const c = e.target.closest('[data-c]'); if (c) d.color = c.dataset.c;
  if (e.target.closest('[data-w]')) d.w = ({ 1: 2, 2: 3, 3: 4, 4: 1 })[Math.round(d.w || 1.5) || 1] || 2;
  if (e.target.closest('[data-dash]')) d.dash = !d.dash;
  if (e.target.closest('[data-copy]')) { const k = { ...JSON.parse(JSON.stringify(d)), id: Date.now() }; const ms = barMs() * 3; k.pts = k.pts.map(q => ({ t: q.t + ms, p: q.p })); D.push(k); sel = k.id; }
  if (e.target.closest('[data-del]')) { D = D.filter(x => x.id !== sel); sel = null; }
  save(); showSel(); A().redraw(); });
function showSel() { const d = D.find(x => x.id === sel); selbar.hidden = !d; if (!d) return;
  for (const b of selbar.querySelectorAll('[data-c]')) b.classList.toggle('on', b.dataset.c === d.color);
  selbar.querySelector('[data-w]').textContent = Math.round(d.w || 1.5) + 'px'; selbar.querySelector('[data-dash]').textContent = d.dash ? '- - -' : '───'; }
for (const el of [bar, selbar]) for (const ev of ['pointerdown', 'mousedown', 'wheel', 'dblclick']) el.addEventListener(ev, e => e.stopPropagation());
document.addEventListener('pointerdown', e => { if (!bar.contains(e.target)) closeFly(); });

// ---------- text input ----------
function editText(d) {
  const p = px(d.pts[0]); if (!p) return;
  const inp = document.createElement('input'); inp.className = 'drawtext'; inp.value = d.text || ''; inp.placeholder = 'Текст…'; inp.style.left = p.x + 'px'; inp.style.top = (p.y - 13) + 'px'; inp.style.color = d.type === 'note' || /^#(e8e9eb|fff|ffffff)$/i.test(d.color) ? amsC('ink') : d.color;
  host.appendChild(inp); inp.focus(); inp.select();
  let closed = false;
  const done = () => { if (closed) return; closed = true; d.text = inp.value.trim(); if (!d.text) D = D.filter(x => x !== d); inp.remove(); save(); showSel(); A().redraw(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') done(); });
  inp.addEventListener('blur', done);
  for (const ev of ['pointerdown', 'mousedown', 'wheel']) inp.addEventListener(ev, e => e.stopPropagation());
}

// ---------- mouse ----------
const pt = e => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const lock = on => A().chart.applyOptions({ handleScroll: !on, handleScale: !on });
const block = e => { e.stopPropagation(); e.preventDefault(); };
const ours = e => bar.contains(e.target) || selbar.contains(e.target) || (e.target.closest && e.target.closest('.cplus,.cpmenu,.cauto,.possel,.tcx')) || (e.target.classList && e.target.classList.contains('drawtext'));   // clicks on the toolbar are not clicks on the chart
function finish(d) {
  if (d.type === 'ruler') { ruler = d; setTool(pointer); return; }
  if (d.type === 'zoom') { const l = d.pts.map(q => logicalOf(q.t)); if (Math.abs(l[1] - l[0]) >= 3) ts().setVisibleLogicalRange({ from: Math.min(...l), to: Math.max(...l) }); setTool(pointer); return; }
  snap(); D.push(d); sel = d.id; window.amsPosDeselect && window.amsPosDeselect(); save(); done1(); showSel(); if (TXT.has(d.type)) editText(d);
}
host.addEventListener('pointerdown', e => {
  if (e.defaultPrevented || ours(e) || !A() || !A().ovX || e.button !== 0) return;   // the position tool got it first
  const m = pt(e); closeFly();
  if (m.x > ts().width()) return;   // price axis
  if (ruler) { ruler = null; A().redraw(); if (isPointer(tool)) { block(e); return; } }
  if (!isPointer(tool)) {
    const n = T[tool][1], q = toPt(m, n < 0); if (!q) return;
    if (n < 0) { free = { id: Date.now(), type: tool, color: DEFC[tool] || COLORS[0], pts: [q] }; lock(true); host.setPointerCapture(e.pointerId); block(e); return; }
    if (!draft) {
      draft = { id: Date.now(), type: tool, color: DEFC[tool] || COLORS[0], pts: [q] };
      if (tool === 'emoji') draft.text = emo;
      if (n === 1) { const d = draft; draft = null; finish(d); } else draft.pts.push({ ...q });
    } else { draft.pts[draft.pts.length - 1] = q; if (draft.pts.length >= T[draft.type][1]) { const d = draft; draft = null; finish(d); } else draft.pts.push({ ...q }); }
    A().redraw(); block(e); return;
  }
  const h = hit(m);
  if (!h) { if (sel) { sel = null; showSel(); A().redraw(); } return; }
  sel = h.d.id; window.amsPosDeselect && window.amsPosDeselect(); showSel(); snap();
  drag = { d: h.d, part: h.part, m0: m, p0: h.d.pts.map(q => ({ ...q })), l0: h.d.pts.map(q => logicalOf(q.t)), fine: h.d.type === 'brush' || h.d.type === 'marker' };
  lock(true); host.setPointerCapture(e.pointerId); A().redraw(); block(e);
}, true);
host.addEventListener('pointermove', e => {
  if (!A() || !A().ovX || (!free && !drag && ours(e))) return;
  const m = pt(e);
  if (free) { const q = toPt(m, true), lp = px(free.pts[free.pts.length - 1]); if (q && (!lp || Math.hypot(lp.x - m.x, lp.y - m.y) > 2)) { free.pts.push(q); A().redraw(); } block(e); return; }
  if (draft) { const q = toPt(m); if (q) { draft.pts[draft.pts.length - 1] = q; A().redraw(); } return; }
  if (!drag) {
    if (!isPointer(tool)) return;
    const h = hit(m), id = h ? h.d.id : null; if (id !== hov) { hov = id; A().redraw(); }
    const c = h ? (h.part === 'body' ? 'move' : 'pointer') : ''; if (c !== cur && (c || cur)) { if (!e.defaultPrevented) host.style.cursor = c || (pointer === 'arrow' ? 'default' : ''); cur = c; }
    return;
  }
  const d = drag.d, q = toPt(m, drag.fine); if (!q) return;
  if (drag.part === 'body') {
    const dl = ts().coordinateToLogical(m.x) - ts().coordinateToLogical(drag.m0.x), dp = C().coordinateToPrice(m.y) - C().coordinateToPrice(drag.m0.y), k = drag.fine ? dl : Math.round(dl);
    d.pts = drag.p0.map((p0, i) => ({ t: timeOf((drag.fine ? drag.l0[i] : Math.round(drag.l0[i])) + k), p: p0.p + dp }));
  } else d.pts[drag.part] = q;
  A().redraw(); block(e);
}, true);
const end = () => {
  if (free) { const d = free; free = null; lock(false); if (d.pts.length > 1) finish(d); A().redraw(); return; }
  if (!drag) return; drag = null; lock(false); save(); A().redraw();
};
host.addEventListener('pointerup', end, true); host.addEventListener('pointercancel', end, true);
host.addEventListener('dblclick', e => { if (ours(e)) return; const h = hit(pt(e)); if (h && TXT.has(h.d.type)) { block(e); editText(h.d); } }, true);
document.addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const kk = /^Key[A-Z]$/.test(e.code || '') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();   // the physical key: works on the Bulgarian layout too
  if ((e.ctrlKey || e.metaKey) && kk === 'z' && undo.length) { D = JSON.parse(undo.pop()); sel = null; save(); showSel(); A().redraw(); e.preventDefault(); return; }
  if (e.altKey && KEYS[kk]) { setTool(KEYS[kk]); e.preventDefault(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && D.some(x => x.id === sel)) { snap(); D = D.filter(x => x.id !== sel); sel = null; save(); showSel(); A().redraw(); }
  if (e.key === 'Escape') { closeFly(); ruler = null; if (draft || free || !isPointer(tool)) setTool(pointer); sel = null; showSel(); A() && A().redraw(); }
});
setTool(pointer === 'arrow' ? 'arrow' : 'cross');
// on a short screen the buttons get a little smaller so the whole bar fits next to the chart
const fit = () => { if (matchMedia('(max-width:700px)').matches) { bar.style.removeProperty('--bh'); return; }
  if (rail) { const n = bar.querySelectorAll(':scope > .dgb:not(.drawtoggle), :scope > .dg').length; bar.style.setProperty('--bh', Math.max(20, Math.min(34, Math.floor((rail.clientHeight - 12 - 2 * 9) / n) - 1)) + 'px'); return; }
  const n = bar.querySelectorAll(':scope > .dgb:not(.drawtoggle), :scope > .dg').length, pane = (() => { try { return A().chart.panes()[0].getHeight(); } catch { return host.clientHeight; } })(), free = Math.min(host.clientHeight, pane) - bar.offsetTop - 10 - 8 - 2 * 9;   // stay above the WINDOW pane
  bar.style.setProperty('--bh', Math.max(20, Math.min(32, Math.floor(free / n) - 1)) + 'px'); };
new ResizeObserver(fit).observe(host); fit(); window.amsDrawFit = fit;
addEventListener('ams-sym', e => { csym = e.detail; D = loadFor(csym); sel = null; draft = free = ruler = null; undo = []; showSel(); if (A()) A().redraw(); });
window.amsDrawDeselect = () => { if (sel) { sel = null; showSel(); A() && A().redraw(); } };   // a position was selected: only one bar on top
window.amsDrawTool = () => ({ pointer: isPointer(tool), n: T[tool] ? T[tool][1] : 0 });   // for the finger crosshair (touchdraw.js)
window.amsDrawAdd = (type, p) => { const X = A().ovX; if (!X || !X.length) return; snap(); D.push({ id: Date.now(), type, color: DEFC[type] || COLORS[0], pts: [{ t: X[X.length - 1].t, p }] }); save(); A().redraw(); };   // from the plus on the chart
}
