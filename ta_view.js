// AMS терминал - слоят „Технически анализ“ на графиката (Инструменти): това, което AMS Technical Analysis (Smart Money Concepts)
// показва по подразбиране в TradingView - голяма и вътрешна структура (BOS/CHoCH), Strong/Weak High/Low, последните 5 вътрешни
// order block-а, равни върхове и дъна (EQH/EQL) и седмичния VWAP. Смята се само от затворените свещи, затова нищо не се появява
// и после не изчезва по време на свещта. Описание на цената, не сигнал: в теста от 2017/2019 насам нито едно от тях няма предимство.
(function () {
  'use strict';
  const BULL = '#089981', BEAR = '#f23645', VW = '#4caf50';
  let key = null, R = null, VWAP = null;
  const calc = X => { const k = X.length + ':' + (X.length ? X[X.length - 1].t : 0) + ':' + (X[0] ? X[0].t : 0); if (k === key) return; key = k;
    R = window.amsSMC.smc(X); VWAP = R.vwap; };
  const label = (g, txt, x, y, color, above, size) => { g.font = `${size || 10}px JetBrains Mono, monospace`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = above ? 'bottom' : 'top'; g.fillText(txt, x, y + (above ? -2 : 2)); };
  function paint(g, X, v) {   // v: { a, b, W, H, Y, xs, mark }
    if (!window.amsSMC || !X || X.length < 60) return; calc(X);
    const { a, b, W, Y, xs } = v, n = X.length, inView = (x0, x1) => x1 >= a - 1 && x0 <= b + 1;
    g.save(); g.lineWidth = 1;
    // weekly VWAP
    g.strokeStyle = VW; g.lineWidth = 2; g.beginPath(); let on = false, w0 = null;
    for (let i = Math.max(0, a - 1); i <= Math.min(n - 1, b + 1); i++) { const p = VWAP[i], x = xs(i), y = Y(p); const w = Math.floor((X[i].t / 864e5 + 3) / 7);
      if (x == null || y == null || !(p > 0)) { on = false; continue; } if (!on || w !== w0) { g.moveTo(x, y); on = true; } else g.lineTo(x, y); w0 = w; }
    g.stroke(); g.lineWidth = 1;
    // internal order blocks: the last 5 still standing
    const ob = R.iobs.filter(z => z.end == null).slice(-5);
    for (const z of ob) { const x0 = xs(z.x), y0 = Y(z.top), y1 = Y(z.btm); if (x0 == null || y0 == null || y1 == null || x0 > W) continue;
      const bull = z.dir === 1; g.fillStyle = bull ? 'rgba(49,121,245,.2)' : 'rgba(247,124,128,.2)'; g.fillRect(Math.max(0, x0), y0, W - Math.max(0, x0), Math.max(1, y1 - y0)); }
    // structure: line from the broken high/low to the candle that closed through it
    for (const e of R.events) { if (!inView(e.x, e.at)) continue; const x0 = xs(e.x), x1 = xs(e.at), y = Y(e.y); if (x0 == null || x1 == null || y == null) continue;
      const c = e.dir > 0 ? BULL : BEAR; g.strokeStyle = c; g.setLineDash(e.int ? [4, 3] : []); g.beginPath(); g.moveTo(x0, y + .5); g.lineTo(x1, y + .5); g.stroke(); g.setLineDash([]);
      label(g, e.k, (x0 + x1) / 2, y, c, e.dir > 0, e.int ? 9 : 10); }
    // equal highs / lows
    g.setLineDash([1, 3]);
    for (const e of R.eq) { if (!inView(e.x0, e.x)) continue; const x0 = xs(e.x0), x1 = xs(e.x), y0 = Y(e.y0), y1 = Y(e.y1); if ([x0, x1, y0, y1].some(q => q == null)) continue;
      const c = e.k === 'EQH' ? BEAR : BULL; g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); label(g, e.k, (x0 + x1) / 2, e.k === 'EQH' ? Math.min(y0, y1) : Math.max(y0, y1), c, e.k === 'EQH', 9); }
    g.setLineDash([]);
    // strong / weak high and low: the extremes since the last swing, by the trend of the last break
    const L = n - 1, tr = R.trend[L], up = Math.max(R.up[L], v.mark || 0), dn = Math.min(R.dn[L], v.mark || Infinity);
    for (const [p, x, hi] of [[up, up > R.up[L] ? L : R.upX[L], true], [dn, dn < R.dn[L] ? L : R.dnX[L], false]]) { const y = Y(p); let x0 = xs(x); if (y == null) continue; x0 = x0 == null ? 0 : Math.max(0, x0);
      const c = hi ? BEAR : BULL, txt = hi ? (tr < 0 ? 'Strong High' : 'Weak High') : (tr > 0 ? 'Strong Low' : 'Weak Low');
      g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y + .5); g.lineTo(W, y + .5); g.stroke();
      g.textAlign = 'right'; g.font = '10px JetBrains Mono, monospace'; g.fillStyle = c; g.textBaseline = 'middle';   // just left of the high/low itself: the right side is taken by the price labels
      const tw = g.measureText(txt).width, tx = Math.max(tw + 6, x0 - 8); g.fillStyle = 'rgba(8,8,10,.82)'; g.fillRect(tx - tw - 4, y - 7, tw + 8, 14); g.fillStyle = c; g.fillText(txt, tx, y); }
    g.restore(); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }
  window.amsTA = { paint, get res() { return R; } };
})();
