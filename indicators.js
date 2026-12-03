// AMS терминал - индикатори върху графиката: бутон „Индикатори“, списък с търсене, всеки индикатор с ред отгоре
// (име, стойности, настройки, скриване, махане), а тези в отделен панел се свиват и разгъват като в TradingView.
// Смятат се от затворените свещи на графиката. Пазят се в ams_ind.
{
const A = () => window.ams, LW = window.LightweightCharts, host = document.getElementById('chart'), btn = document.getElementById('indbtn');
if (LW && host && btn) {
  const KEY = 'ams_ind', COLORS = ['#4c8dff', '#ffd23f', '#b388ff', '#22c1c3', '#ff7a17', '#f06292', '#9ccc65', amsC('body')];
  const nan = n => Array(n).fill(NaN), fin = v => v != null && isFinite(v);
  const SMA = (a, n) => { const o = nan(a.length); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { if (fin(a[i])) { s += a[i]; c++; } if (i >= n && fin(a[i - n])) { s -= a[i - n]; c--; } if (c === n) o[i] = s / n; } return o; };
  const XMA = (a, n, k) => { const o = nan(a.length); let p = null, s = 0, c = 0; for (let i = 0; i < a.length; i++) { if (!fin(a[i])) continue; if (p == null) { s += a[i]; if (++c === n) o[i] = p = s / n; } else o[i] = p = a[i] * k + p * (1 - k); } return o; };
  const EMA = (a, n) => XMA(a, n, 2 / (n + 1)), RMA = (a, n) => XMA(a, n, 1 / n);
  const WMA = (a, n) => { const o = nan(a.length), d = n * (n + 1) / 2; for (let i = n - 1; i < a.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += a[i - j] * (n - j); o[i] = s / d; } return o; };
  const STD = (a, n) => { const m = SMA(a, n), o = nan(a.length); for (let i = n - 1; i < a.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += (a[i - j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; };
  const ROLL = (a, n, f) => { const o = nan(a.length); for (let i = n - 1; i < a.length; i++) { let v = a[i]; for (let j = 1; j < n; j++) v = f(v, a[i - j]); o[i] = v; } return o; };
  const HH = (a, n) => ROLL(a, n, Math.max), LL = (a, n) => ROLL(a, n, Math.min);
  const TR = B => B.map((x, i) => i ? Math.max(x.h - x.l, Math.abs(x.h - B[i - 1].c), Math.abs(x.l - B[i - 1].c)) : x.h - x.l);
  const L = (d, color, title, o) => Object.assign({ t: 'line', d, color, title }, o), up = '#0ecb81', dn = '#f6465d';
  // g: 0 = върху цената, 1 = в отделен панел. p: настройки. f: връща чертите.
  const DEF = {
    sma: { n: 'SMA', full: 'Проста пълзяща средна', g: 0, p: { n: 50 }, f: (B, C, p, c) => [L(SMA(C, p.n), c, 'SMA')] },
    ema: { n: 'EMA', full: 'Експоненциална пълзяща средна', g: 0, p: { n: 50 }, f: (B, C, p, c) => [L(EMA(C, p.n), c, 'EMA')] },
    wma: { n: 'WMA', full: 'Претеглена пълзяща средна', g: 0, p: { n: 30 }, f: (B, C, p, c) => [L(WMA(C, p.n), c, 'WMA')] },
    bb: { n: 'Bollinger', full: 'Ленти на Болинджър', g: 0, p: { n: 20, k: 2 }, f: (B, C, p, c) => { const m = SMA(C, p.n), s = STD(C, p.n); return [L(m, c, 'средна'), L(m.map((v, i) => v + p.k * s[i]), c, 'горна', { dash: 1 }), L(m.map((v, i) => v - p.k * s[i]), c, 'долна', { dash: 1 })]; } },
    kelt: { n: 'Keltner', full: 'Канал на Келтнер', g: 0, p: { n: 20, k: 2 }, f: (B, C, p, c) => { const m = EMA(C, p.n), a = RMA(TR(B), p.n); return [L(m, c, 'средна'), L(m.map((v, i) => v + p.k * a[i]), c, 'горна', { dash: 1 }), L(m.map((v, i) => v - p.k * a[i]), c, 'долна', { dash: 1 })]; } },
    donch: { n: 'Donchian', full: 'Канал на Дончиан', g: 0, p: { n: 20 }, f: (B, C, p, c) => [L(HH(B.map(x => x.h), p.n), c, 'връх'), L(LL(B.map(x => x.l), p.n), c, 'дъно')] },
    vwap: { n: 'VWAP', full: 'Средна цена по обем за деня', g: 0, p: {}, f: (B, C, p, c) => { let pv = 0, v = 0, day = -1; return [L(B.map(x => { const d = Math.floor(x.t / 864e5); if (d !== day) { day = d; pv = v = 0; } pv += (x.h + x.l + x.c) / 3 * x.v; v += x.v; return v ? pv / v : NaN; }), c, 'VWAP')]; } },
    st: { n: 'SuperTrend', full: 'SuperTrend', g: 0, p: { n: 10, k: 3 }, f: (B, C, p) => { const a = RMA(TR(B), p.n), U = nan(B.length), D = nan(B.length); let ub = NaN, lb = NaN, dir = 1;
        for (let i = 0; i < B.length; i++) { if (!fin(a[i])) continue; const m = (B[i].h + B[i].l) / 2, bu = m + p.k * a[i], bl = m - p.k * a[i]; ub = !fin(ub) || bu < ub || C[i - 1] > ub ? bu : ub; lb = !fin(lb) || bl > lb || C[i - 1] < lb ? bl : lb; if (C[i] > ub) dir = 1; else if (C[i] < lb) dir = -1; if (dir > 0) U[i] = lb; else D[i] = ub; }
        return [L(U, up, 'подкрепа', { w: 2 }), L(D, dn, 'съпротива', { w: 2 })]; } },
    psar: { n: 'Parabolic SAR', full: 'Parabolic SAR', g: 0, p: { step: 0.02, max: 0.2 }, f: (B, C, p, c) => { const o = nan(B.length); if (B.length < 3) return [L(o, c, 'SAR')]; let bull = B[1].c >= B[0].c, sar = bull ? B[0].l : B[0].h, ep = bull ? B[1].h : B[1].l, af = p.step;
        for (let i = 2; i < B.length; i++) { sar += af * (ep - sar); if (bull) { sar = Math.min(sar, B[i - 1].l, B[i - 2].l); if (B[i].l < sar) { bull = false; sar = ep; ep = B[i].l; af = p.step; } else if (B[i].h > ep) { ep = B[i].h; af = Math.min(p.max, af + p.step); } }
          else { sar = Math.max(sar, B[i - 1].h, B[i - 2].h); if (B[i].h > sar) { bull = true; sar = ep; ep = B[i].h; af = p.step; } else if (B[i].l < ep) { ep = B[i].l; af = Math.min(p.max, af + p.step); } } o[i] = sar; }
        return [L(o, c, 'SAR', { dots: 1 })]; } },
    ichi: { n: 'Ichimoku', full: 'Облак на Ишимоку', g: 0, p: { a: 9, b: 26, c: 52 }, f: (B, C, p) => { const H = B.map(x => x.h), Lo = B.map(x => x.l), mid = n => { const h = HH(H, n), l = LL(Lo, n); return h.map((v, i) => (v + l[i]) / 2); }, t = mid(p.a), k = mid(p.b);
        return [L(t, '#4c8dff', 'tenkan'), L(k, '#f6465d', 'kijun'), L(t.map((v, i) => (v + k[i]) / 2), up, 'span A', { shift: p.b }), L(mid(p.c), '#ffd23f', 'span B', { shift: p.b })]; } },
    vol: { n: 'Обем', full: 'Обем на свещите', g: 1, p: {}, f: B => [{ t: 'hist', d: B.map(x => x.v), col: B.map(x => x.c >= x.o ? 'rgba(14,203,129,.6)' : 'rgba(246,70,93,.6)'), title: 'обем' }] },
    rsi: { n: 'RSI', full: 'Индекс на относителната сила', g: 1, p: { n: 14 }, lv: [70, 30], f: (B, C, p, c) => { const g = C.map((v, i) => i ? Math.max(0, v - C[i - 1]) : NaN), l = C.map((v, i) => i ? Math.max(0, C[i - 1] - v) : NaN), ag = RMA(g, p.n), al = RMA(l, p.n); return [L(ag.map((v, i) => 100 - 100 / (1 + v / (al[i] || 1e-12))), c, 'RSI')]; } },
    macd: { n: 'MACD', full: 'MACD', g: 1, p: { a: 12, b: 26, s: 9 }, f: (B, C, p) => { const f = EMA(C, p.a), s = EMA(C, p.b), m = f.map((v, i) => v - s[i]), sg = EMA(m, p.s), h = m.map((v, i) => v - sg[i]); return [{ t: 'hist', d: h, col: h.map(v => v >= 0 ? 'rgba(14,203,129,.55)' : 'rgba(246,70,93,.55)'), title: 'хистограма' }, L(m, '#4c8dff', 'MACD'), L(sg, '#ff7a17', 'сигнал')]; } },
    stoch: { n: 'Stochastic', full: 'Стохастик', g: 1, p: { n: 14, k: 3, d: 3 }, lv: [80, 20], f: (B, C, p) => { const h = HH(B.map(x => x.h), p.n), l = LL(B.map(x => x.l), p.n), raw = C.map((v, i) => (v - l[i]) / ((h[i] - l[i]) || 1e-12) * 100), k = SMA(raw, p.k); return [L(k, '#4c8dff', '%K'), L(SMA(k, p.d), '#ff7a17', '%D')]; } },
    atr: { n: 'ATR', full: 'Среден истински размах', g: 1, p: { n: 14 }, f: (B, C, p, c) => [L(RMA(TR(B), p.n), c, 'ATR')] },
    cci: { n: 'CCI', full: 'Commodity Channel Index', g: 1, p: { n: 20 }, lv: [100, -100], f: (B, C, p, c) => { const tp = B.map(x => (x.h + x.l + x.c) / 3), m = SMA(tp, p.n), o = nan(B.length); for (let i = p.n - 1; i < B.length; i++) { let s = 0; for (let j = 0; j < p.n; j++) s += Math.abs(tp[i - j] - m[i]); o[i] = (tp[i] - m[i]) / (0.015 * s / p.n || 1e-12); } return [L(o, c, 'CCI')]; } },
    adx: { n: 'ADX', full: 'ADX и посока (+DI, −DI)', g: 1, p: { n: 14 }, lv: [25], f: (B, C, p) => { const pd = B.map((x, i) => i && x.h - B[i - 1].h > B[i - 1].l - x.l ? Math.max(0, x.h - B[i - 1].h) : i ? 0 : NaN), md = B.map((x, i) => i && B[i - 1].l - x.l > x.h - B[i - 1].h ? Math.max(0, B[i - 1].l - x.l) : i ? 0 : NaN), tr = TR(B).map((v, i) => i ? v : NaN), a = RMA(tr, p.n), P = RMA(pd, p.n).map((v, i) => 100 * v / (a[i] || 1e-12)), M = RMA(md, p.n).map((v, i) => 100 * v / (a[i] || 1e-12));
        return [L(RMA(P.map((v, i) => 100 * Math.abs(v - M[i]) / ((v + M[i]) || 1e-12)), p.n), amsC('body'), 'ADX', { w: 2 }), L(P, up, '+DI'), L(M, dn, '−DI')]; } },
    obv: { n: 'OBV', full: 'Балансиран обем', g: 1, p: {}, f: (B, C, p, c) => { let s = 0; return [L(B.map((x, i) => s += i ? Math.sign(x.c - B[i - 1].c) * x.v : 0), c, 'OBV')]; } },
    mfi: { n: 'MFI', full: 'Индекс на паричния поток', g: 1, p: { n: 14 }, lv: [80, 20], f: (B, C, p, c) => { const tp = B.map(x => (x.h + x.l + x.c) / 3), o = nan(B.length); for (let i = p.n; i < B.length; i++) { let a = 0, b = 0; for (let j = 0; j < p.n; j++) { const k = i - j, f = tp[k] * B[k].v; if (tp[k] > tp[k - 1]) a += f; else if (tp[k] < tp[k - 1]) b += f; } o[i] = 100 - 100 / (1 + a / (b || 1e-12)); } return [L(o, c, 'MFI')]; } },
    wr: { n: 'Williams %R', full: 'Williams %R', g: 1, p: { n: 14 }, lv: [-20, -80], f: (B, C, p, c) => { const h = HH(B.map(x => x.h), p.n), l = LL(B.map(x => x.l), p.n); return [L(C.map((v, i) => (h[i] - v) / ((h[i] - l[i]) || 1e-12) * -100), c, '%R')]; } },
    roc: { n: 'ROC', full: 'Скорост на промяната, %', g: 1, p: { n: 12 }, lv: [0], f: (B, C, p, c) => [L(C.map((v, i) => i >= p.n ? (v / C[i - p.n] - 1) * 100 : NaN), c, 'ROC')] },
    mom: { n: 'Momentum', full: 'Моментум', g: 1, p: { n: 10 }, lv: [0], f: (B, C, p, c) => [L(C.map((v, i) => i >= p.n ? v - C[i - p.n] : NaN), c, 'Mom')] },
    sd: { n: 'Std Dev', full: 'Стандартно отклонение', g: 1, p: { n: 20 }, f: (B, C, p, c) => [L(STD(C, p.n), c, 'σ')] },
    cmf: { n: 'CMF', full: 'Паричен поток на Чайкин', g: 1, p: { n: 20 }, lv: [0], f: (B, C, p, c) => { const mf = B.map(x => ((x.c - x.l) - (x.h - x.c)) / ((x.h - x.l) || 1e-12) * x.v), a = SMA(mf, p.n), v = SMA(B.map(x => x.v), p.n); return [L(a.map((x, i) => x / (v[i] || 1e-12)), c, 'CMF')]; } },
  };
  const PNAME = { n: 'Период', k: 'Множител', a: 'Бърз', b: 'Бавен', s: 'Сигнал', d: 'Изглаждане', c: 'Дълъг', step: 'Стъпка', max: 'Максимум' };
  // your own indicators, written in Pine Script (kept in ams_pine) and run by PineTS, loaded only when one is used
  const PKEY = 'ams_pine'; let P = []; try { const v = JSON.parse(localStorage.getItem(PKEY) || '[]'); if (Array.isArray(v)) P = v.filter(x => x && x.id && typeof x.code === 'string'); } catch (e) {}
  const saveP = () => { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) {} };
  const defOf = x => x.type === 'pine' ? { n: (P.find(q => q.id === x.pid) || {}).name || 'Pine', full: 'Pine Script', g: x.g ? 1 : 0, p: {}, pine: true } : DEF[x.type];
  let I = []; try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(v)) I = v.filter(x => DEF[x.type] || (x.type === 'pine' && P.some(q => q.id === x.pid))).map(x => ({ id: x.id || Math.random(), type: x.type, pid: x.pid, g: x.g, p: x.type === 'pine' ? {} : Object.assign({}, DEF[x.type].p, x.p), col: x.col, hide: !!x.hide, shut: !!x.shut })); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(I.map(x => ({ id: x.id, type: x.type, pid: x.pid, g: x.g, p: x.p, col: x.col, hide: x.hide, shut: x.shut })))); } catch (e) {} };
  const label = x => { const v = Object.values(x.p); return defOf(x).n + (v.length ? ' ' + v.join(', ') : ''); };
  const fmt = v => !fin(v) ? '–' : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2) + 'М' : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('bg-BG') : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  const legs = document.createElement('div'); legs.className = 'indlegs'; host.appendChild(legs);
  function build(x) {   // makes the series of one indicator and fills them
    if (x.type === 'pine') { buildPine(x); return true; }
    const a = A(), B = a && a.ovX; if (!B || !B.length) return false; const def = DEF[x.type], C = B.map(b => b.c), plots = def.f(B, C, x.p, x.col), step = B.length > 1 ? (B.at(-1).t - B.at(-2).t) / 1000 : 14400;
    if (!x.s) { const pane = def.g ? a.chart.panes().length : 0; x.s = plots.map(pl => { const o = { priceLineVisible: false, lastValueVisible: !!def.g, crosshairMarkerVisible: false, visible: !x.hide };
        const s = pl.t === 'hist' ? a.chart.addSeries(LW.HistogramSeries, Object.assign(o, { priceFormat: { type: 'volume' } }), pane) : a.chart.addSeries(LW.LineSeries, Object.assign(o, { color: pl.color, lineWidth: pl.w || 1, lineStyle: pl.dash ? 2 : 0 }, pl.dots ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 } : {}), pane); return s; });
      if (def.g && def.lv) for (const lv of def.lv) x.s[x.s.length - 1].createPriceLine({ price: lv, color: amsA('mute', .55), lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
    }
    x.last = plots.map(pl => ({ title: pl.title, color: pl.color || amsC('body'), v: [...pl.d].reverse().find(fin) }));
    plots.forEach((pl, i) => { const sh = pl.shift || 0, data = []; for (let k = 0; k < pl.d.length; k++) { if (!fin(pl.d[k])) continue; const j = k + sh, time = j < B.length ? Math.floor(B[j].t / 1000) : Math.floor(B.at(-1).t / 1000) + (j - B.length + 1) * step; data.push(pl.t === 'hist' ? { time, value: pl.d[k], color: pl.col[k] } : { time, value: pl.d[k] }); } x.s[i].setData(data); });
    return true;
  }
  const drop = x => { const a = A(); if (x.s && a) for (const s of x.s) { try { a.chart.removeSeries(s); } catch (e) {} } x.s = null; };
  // The panes share the chart by fixed sizes: an indicator 130 px, a collapsed one 30, WINDOW 120, the price takes the rest. Redone only when a pane
  // is added, removed, collapsed or opened, so a border dragged by hand stays where it was put.
  let lsig = '';
  function layout() { const a = A(); if (!a) return; const panes = a.chart.panes(), sg = panes.length + '|' + I.map(x => x.id + (x.shut ? 's' : '')).join(','); if (sg === lsig) return; lsig = sg; if (panes.length < 2) return;
    const total = panes.reduce((t, p) => t + p.getHeight(), 0), mine = new Map(); for (const x of I) if (defOf(x).g && x.s && x.s.length) { try { mine.set(x.s[0].getPane().paneIndex(), x); } catch (e) {} }
    const want = panes.map((p, i) => { const x = mine.get(i); return !i ? 0 : x ? (x.shut ? 30 : 130) : (window.amsWinH ? window.amsWinH() : 120); }); let rest = want.reduce((t, v) => t + v, 0); const room = Math.max(90, total - 240);
    if (rest > room) { const fixed = want.filter(v => v === 30).reduce((t, v) => t + v, 0), k = Math.max(0.35, (room - fixed) / ((rest - fixed) || 1)); for (let i = 1; i < want.length; i++) if (want[i] !== 30) want[i] = Math.max(48, Math.round(want[i] * k)); rest = want.reduce((t, v) => t + v, 0); }
    want[0] = Math.max(120, total - rest); try { panes.forEach((p, i) => p.setStretchFactor(want[i])); } catch (e) {} }
  function fit() {   // the rows sit at the top of their pane; overlays stack under the chart's own readout
    layout(); const a = A(); if (!a) return; const panes = a.chart.panes(), tops = []; let y = 0; for (const p of panes) { tops.push(y); y += p.getHeight() + 1; }
    const hud = host.querySelector('.hud'); let oy = hud ? hud.offsetTop + hud.offsetHeight + 6 : 8;
    legs.innerHTML = I.map(x => { const def = defOf(x); let top; if (def.g && !(x.err && !(x.s && x.s.length))) { let pi = -1; try { pi = x.s && x.s.length ? x.s[0].getPane().paneIndex() : -1; } catch (e) {} if (pi < 0) return ''; top = tops[pi] + 4; } else { top = oy; oy += 24; }
      return `<div class="indleg${x.hide ? ' off' : ''}" style="top:${top}px" data-id="${x.id}"><b>${label(x).replace(/</g, '&lt;')}</b>${x.err ? `<span class="inderr" title="${String(x.err).replace(/"/g, '&quot;').replace(/</g, '&lt;')}">грешка</span>` : x.busy && !x.last ? '<span>смята…</span>' : ''}${x.stats && !x.err ? `<span title="Сделки на стратегията върху свещите на графиката">${x.stats.n} ${x.stats.n === 1 ? 'сделка' : 'сделки'}${x.stats.n ? ' · ' + Math.round(x.stats.win / x.stats.n * 100) + '% печеливши' : ''}</span>` : ''}${x.shut || x.hide ? '' : (x.last || []).map(l => `<span style="color:${l.color}" title="${l.title}">${fmt(l.v)}</span>`).join('')}<i>${def.g ? `<button type="button" data-a="shut" title="${x.shut ? 'Разгъни' : 'Свий'}">${x.shut ? '▸' : '▾'}</button>` : ''}<button type="button" data-a="hide" title="${x.hide ? 'Покажи' : 'Скрий'}">${x.hide ? '◌' : '●'}</button>${def.pine ? '<button type="button" data-a="set" title="Редактирай кода">✎</button>' : Object.keys(x.p).length ? '<button type="button" data-a="set" title="Настройки">⚙</button>' : ''}<button type="button" data-a="del" title="Махни">✕</button></i></div>`; }).join('');
  }
  let sig = ''; function refresh(force) { const a = A(), B = a && a.ovX; if (!B || !B.length) return; const s = B.length + '|' + B.at(-1).t + '|' + B.at(-1).c + '|' + a.tf; if (!force && s === sig) return; sig = s; for (const x of I) build(x); fit(); }
  function add(type) { const n = I.filter(x => x.type === type).length, def = DEF[type]; const x = { id: Date.now() + Math.random(), type, p: Object.assign({}, def.p), col: COLORS[(I.length + n) % COLORS.length], hide: false, shut: false }; I.push(x); save(); build(x); fit(); count(); }
  legs.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b) return; const x = I.find(q => String(q.id) === b.closest('.indleg').dataset.id); if (!x) return; const act = b.dataset.a;
    if (act === 'del') { drop(x); I = I.filter(q => q !== x); } else if (act === 'hide') { x.hide = !x.hide; if (x.s) for (const s of x.s) s.applyOptions({ visible: !x.hide }); }
    else if (act === 'shut') x.shut = !x.shut;
    else if (act === 'set') return x.type === 'pine' ? editor(x.pid) : edit(x); save(); fit(); setTimeout(fit, 60); count(); });
  function edit(x) { const d = document.createElement('dialog'); d.className = 'ndlg inddlg'; d.innerHTML = `<div class="nd-h"><span class="imp" style="background:${x.col}"></span><div><b>${DEF[x.type].n}</b><small>${DEF[x.type].full}</small></div><button type="button" class="nd-x" aria-label="Затвори">✕</button></div><form>${Object.keys(x.p).map(k => `<label>${PNAME[k] || k}<input name="${k}" type="number" step="any" min="0" value="${x.p[k]}" required></label>`).join('')}<button type="submit">Приложи</button></form>`;
    document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('.nd-x')) d.close(); }); d.addEventListener('close', () => d.remove());
    d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); for (const k of Object.keys(x.p)) { const v = +e.target.elements[k].value; if (v > 0) x.p[k] = k === 'step' || k === 'max' || k === 'k' ? v : Math.max(1, Math.round(v)); } save(); build(x); fit(); d.close(); }); d.showModal(); }
  // the picker
  const count = () => { const n = document.getElementById('indn'); if (n) n.textContent = I.length || ''; };
  // ---------- the list: Любими · Всички · Моите скриптове (your own indicators, strategies and libraries in Pine Script) ----------
  const FKEY = 'ams_indfav'; let FAV = []; try { const v = JSON.parse(localStorage.getItem(FKEY) || '[]'); if (Array.isArray(v)) FAV = v; } catch (e) {}
  const scType = code => /(^|\n)\s*strategy\s*\(/.test(code) ? 'strategy' : /(^|\n)\s*library\s*\(/.test(code) ? 'library' : 'indicator', TNAME = { indicator: 'индикатор', strategy: 'стратегия', library: 'библиотека' };
  const esc2 = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function pick(tab0) { const d = document.createElement('dialog'); d.className = 'ndlg cmdk indpick';
    d.innerHTML = '<input type="text" placeholder="Търси: RSI, MACD, Bollinger, име на твой скрипт…" autocomplete="off" spellcheck="false" aria-label="Търси индикатор или скрипт"><div class="indtabs" role="tablist"><button type="button" role="tab" data-t="fav">★ Любими<i></i></button><button type="button" role="tab" data-t="all">Всички<i></i></button><button type="button" role="tab" data-t="mine">Моите скриптове<i></i></button></div><div class="cmdlist"></div><div class="cmdfoot"><span>клик добавя на графиката</span><span>★ слага в Любими</span><span>Esc затваря</span></div>';
    document.body.appendChild(d); const inp = d.querySelector('input'), list = d.querySelector('.cmdlist'); let tab = tab0 || (FAV.length ? 'fav' : 'all');
    const star = k => `<button type="button" class="indstar${FAV.includes(k) ? ' on' : ''}" data-fav="${k}" aria-label="Любим" aria-pressed="${FAV.includes(k)}" title="${FAV.includes(k) ? 'Махни от Любими' : 'Сложи в Любими'}">★</button>`;
    const rowB = ([k, v]) => `<div class="indrow">${star(k)}<button type="button" class="cmdi" data-k="${k}"><span>${v.n}</span><b>${v.full}${I.some(x => x.type === k) ? ' · сложен' : ''}</b></button></div>`;
    const rowP = x => { const t = scType(x.code); return `<div class="indrow mine">${star('p:' + x.id)}<button type="button" class="cmdi" data-pid="${x.id}"><span>${esc2(x.name)}</span><b><em class="sctype ${t}">${TNAME[t]}</em>${I.some(i => i.pid === x.id) ? ' на графиката' : ''}</b></button><button type="button" class="pinebtn" data-ed="${x.id}" title="Отвори в редактора" aria-label="Отвори в редактора">✎</button><button type="button" class="pinebtn" data-rm="${x.id}" title="Изтрий скрипта" aria-label="Изтрий скрипта">✕</button></div>`; };
    const draw = () => { const q = inp.value.trim().toLowerCase(), hitB = ([k, v]) => !q || (v.n + ' ' + v.full + ' ' + k).toLowerCase().includes(q), hitP = x => !q || (x.name + ' ' + TNAME[scType(x.code)]).toLowerCase().includes(q);
      FAV = FAV.filter(k => k.startsWith('p:') ? P.some(x => 'p:' + x.id === k) : DEF[k]);
      for (const b of d.querySelectorAll('.indtabs button')) { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.querySelector('i').textContent = b.dataset.t === 'fav' ? (FAV.length || '') : b.dataset.t === 'mine' ? (P.length || '') : ''; }
      const news = '<div class="indnew"><button type="button" class="cmdi pinenew" data-new="1"><span>＋ Нов скрипт</span><b>индикатор, стратегия или библиотека: разбира се от самия код, както в TradingView</b></button></div>';   // one door: what the script is, is read from its first lines
      if (tab === 'fav') { const rows = FAV.map(k => k.startsWith('p:') ? P.find(x => 'p:' + x.id === k) : [k, DEF[k]]).filter(x => Array.isArray(x) ? hitB(x) : hitP(x));
        list.innerHTML = rows.map(x => Array.isArray(x) ? rowB(x) : rowP(x)).join('') || `<p class="cmdnone">${FAV.length ? 'Няма такъв в Любими.' : 'Още нямаш любими. Натисни звездата до индикатор или скрипт и той ще стои тук.'}</p>`; }
      else if (tab === 'mine') { const rows = P.filter(hitP); list.innerHTML = news + (rows.map(rowP).join('') || `<p class="cmdnone">${P.length ? 'Няма такъв скрипт.' : 'Още нямаш свои скриптове. Тук стоят индикаторите, стратегиите и библиотеките, които напишеш на Pine Script.'}</p>`); }
      else { const rows = Object.entries(DEF).filter(hitB), mine = P.filter(hitP);
        list.innerHTML = [0, 1].map(g => { const r = rows.filter(x => x[1].g === g); return r.length ? `<p class="indgrp">${g ? 'В отделен панел под графиката' : 'Върху цената'}</p>` + r.map(rowB).join('') : ''; }).join('') + (mine.length ? '<p class="indgrp">Моите скриптове</p>' + mine.map(rowP).join('') : '') || '<p class="cmdnone">Няма такъв индикатор.</p>'; } };
    inp.addEventListener('input', draw); d.querySelector('.indtabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; draw(); inp.focus(); } });
    list.addEventListener('click', e => { const fv = e.target.closest('[data-fav]'), ed = e.target.closest('[data-ed]'), rm = e.target.closest('[data-rm]'), b = e.target.closest('.cmdi');
      if (fv) { const k = fv.dataset.fav; FAV = FAV.includes(k) ? FAV.filter(x => x !== k) : FAV.concat(k); try { localStorage.setItem(FKEY, JSON.stringify(FAV)); } catch (e2) {} return draw(); }
      if (ed) { d.close(); return editor(ed.dataset.ed); }
      if (rm) { if (rm.dataset.sure !== '1') { rm.dataset.sure = '1'; rm.textContent = 'изтрий?'; rm.classList.add('sure'); setTimeout(() => { if (rm.isConnected) draw(); }, 2500); return; }   // the second click deletes: a script cannot be brought back
        const id = rm.dataset.rm; for (const x of I.filter(i => i.pid === id)) drop(x); I = I.filter(i => i.pid !== id); P = P.filter(x => x.id !== id); saveP(); save(); fit(); count(); return draw(); }
      if (!b) return; if (b.dataset.new) { d.close(); return editor(null); }
      if (b.dataset.pid) { const sc = P.find(x => x.id === b.dataset.pid); if (sc && scType(sc.code) === 'library') { d.close(); return editor(sc.id); } addPine(b.dataset.pid); } else add(b.dataset.k); draw(); });
    d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove()); d.showModal(); draw(); inp.focus(); }
  // ---------- Pine Script
  let lib = null; const loadLib = () => lib || (lib = new Promise((ok, bad) => { if (window.PineTS) return ok(); const el = document.createElement('script'); el.src = 'pinets.js'; el.onload = () => ok(); el.onerror = () => { lib = null; bad(new Error('Двигателят за Pine Script не се зареди.')); }; document.head.appendChild(el); }));
  const TA = 'sma ema wma rma vwma swma alma hma rsi stoch atr tr cci mfi obv mom roc macd bb bbw kc kcw dmi supertrend sar wpr tsi cmo cog change cross crossover crossunder highest lowest highestbars lowestbars pivothigh pivotlow valuewhen barssince cum stdev dev variance correlation linreg percentrank percentile_linear_interpolation percentile_nearest_rank rising falling median range vwap'.split(' '), MATH = 'abs max min round floor ceil sqrt pow log log10 exp sign avg'.split(' '), COL = 'red green blue orange yellow purple white black gray silver aqua lime maroon navy olive teal fuchsia'.split(' ');
  function toV5(code) {   // versions 1-4 are rewritten into version 5 for the common cases (the engine runs 5 and 6)
    const m = code.match(/\/\/\s*@version\s*=\s*(\d+)/), v = m ? +m[1] : 2; if (v >= 5) return code;
    let s = (m ? code.replace(/\/\/\s*@version\s*=\s*\d+/, '//@version=5') : '//@version=5\n' + code).replace(/(^|[^.\w])study\s*\(/g, '$1indicator(');
    const pre = (ns, names) => { s = s.replace(new RegExp('(^|[^.\\w])(' + names.join('|') + ')\\s*\\(', 'g'), (_, a, f) => a + ns + '.' + f + '('); }; pre('ta', TA); pre('math', MATH);
    s = s.replace(/(^|[^.\w])sum\s*\(/g, '$1math.sum(').replace(/(^|[^.\w])security\s*\(/g, '$1request.security(').replace(/(^|[^.\w])tostring\s*\(/g, '$1str.tostring(').replace(/(^|[^.\w])tonumber\s*\(/g, '$1str.tonumber(');
    s = s.replace(/,\s*transp\s*=\s*[\d.]+/g, '').replace(/,\s*type\s*=\s*(input\.)?\w+/g, '');
    if (v <= 3) s = s.split('\n').map(line => /^\s*\/\//.test(line) ? line : line.replace(new RegExp('(^|[^.\\w#"\'])(' + COL.join('|') + ')\\b(?!\\s*[=(.])', 'g'), '$1color.$2')).join('\n');
    return s;
  }
  async function runPine(code) { const a = A(), B = a && a.ovX; if (!B || !B.length) throw new Error('Графиката още зарежда.'); await loadLib(); const step = B.length > 1 ? B.at(-1).t - B.at(-2).t : 144e5;
    const r = await new window.PineTS(B.map(b => ({ openTime: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v || 0, closeTime: b.t + step - 1 }))).run(toV5(code)); const out = [], skip = [];
    for (const [name, v] of Object.entries(r.plots || {})) { const o = v.options || {}, st = String(o.style || ''), d = v.data || []; if (name.startsWith('__')) continue;
      if (/background|label|drawing|fill|table|box|candle|bar/.test(st)) { skip.push(st); continue; }
      if (st === 'hline') { const f = d.find(q => fin(q.value)); if (f) out.push({ k: 'hline', title: name, v: f.value, color: o.color }); continue; }
      if (/shape|char|arrow/.test(st)) { out.push({ k: 'shape', title: name, pts: d.filter(q => q.value && q.value !== 0).map(q => ({ time: Math.floor(q.time / 1000), o: q.options || o })) }); continue; }
      out.push({ k: /histogram|columns/.test(st) ? 'hist' : /circles|cross/.test(st) ? 'dots' : 'line', title: name, color: o.color || null, w: Math.min(4, o.linewidth || 1), pts: d.filter(q => fin(q.value)).map(q => { const c = q.options && q.options.color; return c && c !== o.color ? { time: Math.floor(q.time / 1000), value: q.value, color: c } : { time: Math.floor(q.time / 1000), value: q.value }; }) }); }
    // a strategy: its trades become marks on the candles (arrow in, dot out) and a short result, as in TradingView's tester
    const S = r.strategy && r.strategy.config ? r.strategy : null, lib = !S && /(^|\n)\s*library\s*\(/.test(code); let stats = null;
    if (S) { const cl = S.closedtrades || [], op = S.opentrades || [], pts = [], sec = t => Math.floor(t / 1000);
      for (const t of [...cl, ...op]) { const long = !(t.size < 0); pts.push({ time: sec(t.entry_time), o: { shape: long ? 'arrowup' : 'arrowdown', location: long ? 'belowbar' : 'abovebar', color: long ? up : dn } }); if (t.exit_time) pts.push({ time: sec(t.exit_time), o: { shape: 'circle', location: long ? 'abovebar' : 'belowbar', color: '#8b8f96' } }); }
      if (pts.length) out.push({ k: 'shape', title: 'сделки', pts });
      const win = S.wintrades || 0, loss = S.losstrades || 0, gp = S.grossprofit || 0, gl = Math.abs(S.grossloss || 0);
      stats = { n: cl.length, open: op.length, win, loss, net: S.netprofit || 0, cap: S.initial_capital || 0, dd: S.max_drawdown || 0, pf: gl > 0 ? gp / gl : null }; }
    const lines = out.some(q => q.k === 'line' || q.k === 'hist' || q.k === 'dots');
    return { kind: S ? 'strategy' : lib ? 'library' : 'indicator', overlay: S ? !!S.config.overlay || !lines : !!(r.indicator && r.indicator.overlay), title: (S ? S.config.title : r.indicator && r.indicator.title) || '', plots: out, skip: [...new Set(skip)], stats, bars: B.length };
  }
  const MSHAPE = s => /up/.test(s) ? 'arrowUp' : /down/.test(s) ? 'arrowDown' : /circle/.test(s) ? 'circle' : 'square', MPOS = l => /above|top/i.test(l || '') ? 'aboveBar' : /below|bottom/i.test(l || '') ? 'belowBar' : 'inBar';
  async function buildPine(x) {
    const sc = P.find(q => q.id === x.pid), a = A(); if (!sc || !a || x.busy) return; x.busy = true; let res;
    try { res = await runPine(sc.code); x.err = ''; } catch (e) { x.err = String(e && e.message || e); x.busy = false; fit(); return; }
    const kinds = res.plots.map(q => q.k).join(',') + '|' + res.overlay; if (x.s && x.kinds !== kinds) drop(x); x.kinds = kinds; x.g = res.overlay ? 0 : 1; const B = a.ovX;
    if (!x.s) { const pane = x.g ? a.chart.panes().length : 0, base = { priceLineVisible: false, crosshairMarkerVisible: false, visible: !x.hide }; x.s = []; x.map = []; x.mk = null; let ci = 0;
      for (const q of res.plots) { if (q.k === 'hline' || q.k === 'shape') { x.map.push(null); continue; } const col = q.color || COLORS[ci++ % COLORS.length];
        const s = q.k === 'hist' ? a.chart.addSeries(LW.HistogramSeries, Object.assign({ color: col, lastValueVisible: false }, base), pane) : a.chart.addSeries(LW.LineSeries, Object.assign({ color: col, lineWidth: q.w, lastValueVisible: !!x.g }, base, q.k === 'dots' ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 } : {}), pane); x.s.push(s); x.map.push(s); }
      if (!x.s.length || res.plots.some(q => q.k === 'shape')) { const h = a.chart.addSeries(LW.LineSeries, Object.assign({ lineVisible: false, lastValueVisible: false, color: 'rgba(0,0,0,0)' }, base), pane); x.helper = h; x.s.push(h); } else x.helper = null;
      const first = x.s[0]; for (const q of res.plots) if (q.k === 'hline') first.createPriceLine({ price: q.v, color: q.color || amsA('mute', .6), lineStyle: 2, lineWidth: 1, axisLabelVisible: false, title: '' }); }
    res.plots.forEach((q, i) => { const s = x.map[i]; if (s) s.setData(q.pts); });
    if (x.helper) { x.helper.setData(B.map(b => ({ time: Math.floor(b.t / 1000), value: x.g ? 0 : b.c }))); const ms = res.plots.filter(q => q.k === 'shape').flatMap(q => q.pts.map(pt => ({ time: pt.time, position: MPOS(pt.o.location), shape: MSHAPE(pt.o.shape || ''), color: pt.o.color || '#ff7a17', size: 1 }))).sort((p1, p2) => p1.time - p2.time);
      try { if (!x.mk) x.mk = LW.createSeriesMarkers(x.helper, ms); else x.mk.setMarkers(ms); } catch (e) {} }
    x.last = res.plots.filter(q => q.pts && q.k !== 'shape').map(q => ({ title: q.title, color: (q.color || amsC('body')), v: q.pts.length ? q.pts.at(-1).value : NaN })); x.skip = res.skip; x.stats = res.stats; x.busy = false; save(); fit();
  }
  function addPine(pid) { const x = { id: Date.now() + Math.random(), type: 'pine', pid, g: 1, p: {}, hide: false, shut: false }; I.push(x); save(); buildPine(x); fit(); count(); }
  const SAMPLE = '//@version=6\nindicator("Моят RSI", overlay=false)\nlen = input.int(14, "Период")\nr = ta.rsi(close, len)\nplot(r, "RSI", color=color.purple, linewidth=2)\nplot(ta.sma(r, 9), "Сигнал", color=color.orange)\nhline(70)\nhline(30)\n';
  const SAMPLE_S = '//@version=6\nstrategy("Моята стратегия", overlay=true)\nfastLen = input.int(9, "Бърза EMA")\nslowLen = input.int(21, "Бавна EMA")\nfast = ta.ema(close, fastLen)\nslow = ta.ema(close, slowLen)\nplot(fast, "Бърза", color=color.aqua)\nplot(slow, "Бавна", color=color.orange)\n\n// влизаме в лонг, когато бързата пресече бавната нагоре, и излизаме при обратното\nif ta.crossover(fast, slow)\n    strategy.entry("Лонг", strategy.long)\nif ta.crossunder(fast, slow)\n    strategy.close("Лонг")\n';
  // ---------- the editor: line numbers, colours, a check after every pause in typing, errors with their line, and a result for strategies ----------
  const KW = new Set('if else for to by while switch var varip true false na and or not import export method type in return break continue'.split(' ')), DECL = new Set(['indicator', 'strategy', 'library', 'study']), NS = new Set('ta math str color request input array matrix map line label box table strategy timeframe syminfo barstate session chart runtime log ticker'.split(' '));
  const SRC = new Set('open high low close volume hl2 hlc3 ohlc4 hlcc4 time bar_index'.split(' ')), FN = new Set('plot plotshape plotchar plotarrow plotcandle plotbar hline fill bgcolor barcolor alert alertcondition nz fixnan float int bool string max min'.split(' '));
  const paint = code => code.replace(/(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(#[0-9a-fA-F]{6,8}\b)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([&<>])/g, (m, com, str, hex, num, id, ch) => {
    const e = m.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    return com ? `<i class="${/^\/\/\s*@/.test(com) ? 'pa' : 'pc'}">${e}</i>` : str ? `<i class="ps">${e}</i>` : hex || num ? `<i class="pn">${e}</i>` : id ? (KW.has(id) ? `<i class="pk">${e}</i>` : DECL.has(id) ? `<i class="pd">${e}</i>` : NS.has(id) ? `<i class="pm">${e}</i>` : SRC.has(id) ? `<i class="pv">${e}</i>` : FN.has(id) ? `<i class="pf">${e}</i>` : e) : e; });
  function explain(msg, code) {   // the engine's message in plain words, and the line it is about
    const L = code.split('\n'), shift = /\/\/\s*@version\s*=\s*\d+/.test(code) ? 0 : 1, find = re => { const i = L.findIndex(l => !/^\s*\/\//.test(l) && re.test(l)); return i < 0 ? null : i + 1; }, w = x => new RegExp('(^|[^.\\w])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w])');
    const T = x => window.T ? window.T(x) : x; let line = null, col = null, bg = msg, m;
    if ((m = /at (\d+):(\d+)/.exec(msg))) { line = Math.max(1, +m[1] - shift); col = +m[2]; }
    if ((m = /Unexpected token (\S+)(?: '([^']*)')?/.exec(msg)) && m[1] === 'EOF') { const open = []; L.forEach((l, i) => { for (const ch of l.replace(/\/\/.*$/, '').replace(/"[^"]*"|'[^']*'/g, '')) { if (ch === '(' || ch === '[') open.push(i + 1); else if (ch === ')' || ch === ']') open.pop(); } });   // the engine points at the end of the file; the line that matters is the one where the bracket was opened
      if (open.length) { line = open[open.length - 1]; col = null; } else { let i = L.length; while (i > 1 && !L[i - 1].trim()) i--; line = i; col = null; } }
    if (m) bg = m[1] === 'EOF' ? 'Кодът свършва по средата на израз: липсва затваряща скоба, аргумент или ред.' : T('Неочакван знак') + ' ' + (m[2] ? '„' + m[2] + '“' : m[1]) + '. ' + T('Провери скобите, запетаите и отстъпа на този ред.');
    else if ((m = /Undeclared identifier "([^"]+)"/.exec(msg))) { bg = T('Непознато име') + ' „' + m[1] + '“. ' + T('Не е дефинирано преди да се ползва, или е сгрешено.'); line = line || find(w(m[1])); }
    else if ((m = /([\w.]+) is not a function/.exec(msg))) { bg = T('Няма такава функция') + ' „' + m[1] + '“.'; line = line || find(w(m[1])); }
    else if ((m = /([\w.]+) is not defined/.exec(msg))) { bg = '„' + m[1] + '“ ' + T('не е дефинирано.') + (/@version/.test(code) ? '' : ' ' + T('Липсва и първият ред //@version=6.')); line = line || find(w(m[1])); }
    else if (/Unsupported Pine Script version/.test(msg)) bg = 'Тази версия на Pine Script не се поддържа. Работят 5 и 6; 3 и 4 се превеждат автоматично.';
    else if (/Графиката още зарежда|не се зареди/.test(msg)) bg = msg;
    return { line: line && line <= L.length ? line : null, col, bg, raw: bg === msg ? '' : msg };
  }
  function editor(pid, kind) { const sc = pid ? P.find(q => q.id === pid) : null, d = document.createElement('dialog'); d.className = 'ndlg pinedlg';
    d.innerHTML = `<div class="pe-top"><input id="pinename" type="text" maxlength="40" placeholder="Име на скрипта" autocomplete="off" aria-label="Име на скрипта"><em class="sctype" id="petype"></em><em class="pever" id="pever"></em><span class="pe-sp"></span><span class="pestate" id="pestate"></span><button type="button" class="nd-x" aria-label="Затвори">✕</button></div>
      <div class="pe"><div class="pe-g" id="peg" aria-hidden="true"></div><div class="pe-c"><pre class="pe-hl" id="pehl" aria-hidden="true"></pre><textarea id="pinecode" class="pe-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Код на Pine Script"></textarea></div></div>
      <div class="pe-stats" id="pestats" hidden></div>
      <div class="pe-con" id="pecon" role="log" aria-live="polite"></div>
      <div class="pe-foot"><span class="pe-keys">Ctrl+Enter проверява · Ctrl+S запазва · Tab отстъп</span><button type="button" id="pinetest">Провери</button><button type="button" id="pinekeep">Запази</button><button type="button" class="go" id="pinesave"></button></div>`;
    document.body.appendChild(d); const $q = id => d.querySelector('#' + id), nm = $q('pinename'), ta = $q('pinecode'), hl = $q('pehl'), gut = $q('peg'), con = $q('pecon'), stats = $q('pestats');
    let cur = sc, errLine = null, last = null, saved = sc ? sc.code : '', savedName = sc ? sc.name : '', seq = 0, timer = 0, armed = false;
    nm.value = sc ? sc.name : ''; ta.value = sc ? sc.code : kind === 'strategy' ? SAMPLE_S : SAMPLE;
    const dirty = () => ta.value !== saved || nm.value.trim() !== savedName, onChart = () => !!cur && I.some(i => i.pid === cur.id);
    const paintAll = () => { const code = ta.value, n = code.split('\n').length, t = scType(code), v = (code.match(/\/\/\s*@version\s*=\s*(\d+)/) || [])[1];
      hl.innerHTML = paint(code) + '\n'; gut.innerHTML = Array.from({ length: n }, (_, i) => `<span${errLine === i + 1 ? ' class="bad"' : ''}>${i + 1}</span>`).join('');
      $q('petype').textContent = TNAME[t]; $q('petype').className = 'sctype ' + t; $q('pever').textContent = v ? (+v >= 5 ? 'v' + v : `v${v} → превежда се към 5`) : 'без //@version';
      $q('pestate').textContent = dirty() ? 'незапазен' : cur ? 'запазен' : ''; $q('pestate').className = 'pestate' + (dirty() ? ' d' : '');
      $q('pinesave').textContent = t === 'library' ? 'Запази библиотеката' : onChart() ? 'Запази и обнови на графиката' : 'Запази и сложи на графиката'; $q('pinekeep').hidden = t === 'library'; };
    const sync = () => { hl.scrollTop = gut.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; };
    const say = (cls, html) => { const now = new Date().toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); con.innerHTML = `<div class="pl ${cls}"><time>${now}</time>${html}</div>`; };
    const goLine = n => { const L = ta.value.split('\n'); let p0 = 0; for (let i = 0; i < n - 1; i++) p0 += L[i].length + 1; ta.focus(); ta.setSelectionRange(p0, p0 + (L[n - 1] || '').length); ta.scrollTop = Math.max(0, (n - 4) * 20.15); sync(); };
    const num = (v, dgt = 2) => (+v).toLocaleString('bg-BG', { minimumFractionDigits: dgt, maximumFractionDigits: dgt });
    async function check(quiet) { const me = ++seq, code = ta.value; if (!quiet) say('run', 'Проверявам…');
      try { const r = await runPine(code); if (me !== seq) return null; errLine = null; last = r; paintAll();
        const n = r.plots.filter(q => q.k !== 'hline' && q.k !== 'shape').length, sh = r.plots.filter(q => q.k === 'shape' && q.title !== 'сделки').length, a = A();
        const what = r.kind === 'library' ? 'не чертае, ползва се от други скриптове' : [n ? `${n} ${n === 1 ? 'линия' : 'линии'}` : '', sh ? `${sh} ${sh === 1 ? 'вид знаци' : 'вида знаци'}` : '', r.overlay ? 'върху цената' : 'в отделен панел'].filter(Boolean).join(' · ');
        const empty = r.kind === 'indicator' && !r.plots.length;
        say(empty ? 'warn' : 'ok', `<b>${empty ? 'Кодът е верен, но не чертае нищо' : 'Без грешки'}</b><span>${empty ? 'добави plot(...), за да се вижда на графиката' : TNAME[r.kind] + ' · ' + what}${r.skip.length ? ' · не се показват: ' + esc2(r.skip.join(', ')) : ''}</span>`);
        if (r.stats) { const st = r.stats, wr = st.n ? Math.round(st.win / st.n * 100) : null; stats.hidden = false;
          stats.innerHTML = [['Сделки', st.n + (st.open ? ` + ${st.open} отворена` : '')], ['Печеливши', wr == null ? '–' : wr + '%'], ['Нетен резултат', (st.net >= 0 ? '+' : '−') + num(Math.abs(st.net)), st.net >= 0 ? 'L' : 'S'], ['Profit factor', st.pf == null ? '–' : num(st.pf)], ['Най-голям спад', '−' + num(st.dd), 'S']].map(([k, v, c]) => `<div><span>${k}</span><b class="${c || ''}">${v}</b></div>`).join('')
            + `<p>Сметнато върху ${r.bars} свещи от графиката, с размера на позицията и капитала от самия скрипт. Минал резултат, не обещание.</p>`; } else stats.hidden = true;
        return r;
      } catch (e) { if (me !== seq) return null; const x = explain(String(e && e.message || e), code); errLine = x.line; last = null; stats.hidden = true; paintAll();
        say('bad', `<b>${x.line ? `Грешка на ред ${x.line}${x.col ? ', знак ' + x.col : ''}` : 'Грешка'}</b><span>${esc2(x.bg)}</span>${x.raw ? `<small>${esc2(x.raw)}</small>` : ''}${x.line ? `<button type="button" class="pl-go" data-line="${x.line}">покажи реда</button>` : ''}`); return null; } }
    const later = () => { clearTimeout(timer); timer = setTimeout(() => check(true), 900); };
    async function keep(put) { const r = await check(false); if (!r) return false; const name = nm.value.trim() || r.title || 'Моят скрипт', code = ta.value; nm.value = name;
      if (cur) { cur.name = name; cur.code = code; } else { cur = { id: 'p' + Date.now().toString(36), name, code }; P.push(cur); } saveP(); saved = code; savedName = name;
      if (r.kind !== 'library') { const on = I.filter(i => i.pid === cur.id); if (on.length) { for (const x of on) buildPine(x); fit(); } else if (put) addPine(cur.id); } count(); paintAll(); return true; }
    ta.addEventListener('input', () => { armed = false; paintAll(); sync(); later(); }); ta.addEventListener('scroll', sync); nm.addEventListener('input', paintAll);
    ta.addEventListener('keydown', e => { const st = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
      if (e.key === 'Tab') { e.preventDefault(); if (e.shiftKey) { const ls = v.lastIndexOf('\n', st - 1) + 1; if (v.slice(ls, ls + 4) === '    ') { ta.setRangeText('', ls, ls + 4, 'end'); ta.setSelectionRange(Math.max(ls, st - 4), Math.max(ls, st - 4)); } } else ta.setRangeText('    ', st, en, 'end'); ta.dispatchEvent(new Event('input')); }
      else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const ls = v.lastIndexOf('\n', st - 1) + 1, line = v.slice(ls, st), ind = (/^[ \t]*/.exec(line) || [''])[0] + (/^\s*(if|else|for|while|switch)\b.*$|=>\s*$/.test(line) ? '    ' : ''); ta.setRangeText('\n' + ind, st, en, 'end'); ta.dispatchEvent(new Event('input')); } });
    d.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') { e.preventDefault(); keep(false); } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); check(false); } });
    const shut = () => { if (dirty() && !armed) { armed = true; say('warn', '<b>Има незапазени промени</b><span>Запази с Ctrl+S, или затвори още веднъж, за да ги изоставиш.</span>'); return; } d.close(); };
    d.addEventListener('cancel', e => { e.preventDefault(); shut(); });
    d.addEventListener('click', async e => { if (e.target.closest('.nd-x')) return shut(); const g = e.target.closest('.pl-go'); if (g) return goLine(+g.dataset.line);
      if (e.target.closest('#pinetest')) { clearTimeout(timer); return check(false); } if (e.target.closest('#pinekeep')) return keep(false);
      if (e.target.closest('#pinesave')) { if (await keep(true) && last && last.kind !== 'library') d.close(); } });
    d.addEventListener('close', () => { clearTimeout(timer); seq++; d.remove(); }); d.showModal(); paintAll(); (sc ? ta : nm).focus(); check(true); }
  btn.addEventListener('click', () => pick());
  window.amsInd = { fit, open: pick, editor }; addEventListener('ams-theme', () => { for (const x of I) drop(x); refresh(true); }); setInterval(() => refresh(false), 2000); addEventListener('amsbot', () => setTimeout(() => refresh(true), 50)); addEventListener('resize', () => setTimeout(fit, 60)); count(); setTimeout(() => refresh(true), 1500);
}
}
