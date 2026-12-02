// AMS терминал - таб „Китове“: големите пазарни поръчки като кръгчета върху 1-минутните свещи,
// нетният им натиск отгоре и списък с последните. Записва ги сървърът (live.js), страницата ги чете от /whale.
{
const root = document.querySelector('.layer[data-l="whale"]'), cv = document.getElementById('whcv');
if (root && cv) {
  const $ = id => document.getElementById(id), ctx = cv.getContext('2d'), tip = $('whtip');
  const usd = v => v >= 1e6 ? (v / 1e6).toLocaleString('bg-BG', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' млн $' : Math.round(v / 1e3) + ' хил $';
  const hm = t => new Date(t).toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' }), px = v => Math.round(v).toLocaleString('bg-BG');
  const C = new Map(), W = new Map(); let last = 0, hours = 3, min = 500e3, since = 0, hot = null, marks = [], err = '';
  const GREEN = '#0ecb81', RED = '#f6465d';
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); marks = [];
    const t1 = last || Date.now(), t0 = t1 - hours * 3600e3, cs = [...C.values()].filter(c => c[0] >= t0 - 60e3).sort((a, b) => a[0] - b[0]);
    ctx.font = '10.5px "JetBrains Mono", ui-monospace, monospace'; ctx.textBaseline = 'middle';
    if (cs.length < 2) { ctx.fillStyle = '#7d8187'; ctx.textAlign = 'center'; ctx.font = '13px Inter, sans-serif'; ctx.fillText(err || 'Чакам данни от сървъра…', w / 2, h / 2); return; }
    const L = 8, R = 62, TOP = 58, B = 24, X = t => L + (t - t0) / (t1 + 60e3 - t0) * (w - L - R);
    let lo = Math.min(...cs.map(c => c[3])), hi = Math.max(...cs.map(c => c[2])); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const Y = p => TOP + (hi - p) / (hi - lo) * (h - TOP - B);
    ctx.textAlign = 'left'; for (let k = 0; k <= 5; k++) { const p = lo + (hi - lo) * k / 5, y = Y(p); ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - R, y); ctx.stroke(); ctx.fillStyle = '#7d8187'; ctx.fillText(px(p), w - R + 8, y); }
    const stepMin = hours <= 1 ? 10 : hours <= 3 ? 30 : 60; ctx.textAlign = 'center';
    for (let t = Math.ceil(t0 / (stepMin * 60e3)) * stepMin * 60e3; t < t1; t += stepMin * 60e3) { ctx.fillStyle = '#7d8187'; ctx.fillText(hm(t), X(t), h - 10); }
    const bw = Math.max(1, (w - L - R) / (hours * 60) * 0.7);
    for (const c of cs) { const x = X(c[0] + 30e3), up = c[4] >= c[1]; ctx.strokeStyle = ctx.fillStyle = up ? 'rgba(14,203,129,.75)' : 'rgba(246,70,93,.75)'; ctx.beginPath(); ctx.moveTo(x, Y(c[2])); ctx.lineTo(x, Y(c[3])); ctx.stroke(); ctx.fillRect(x - bw / 2, Math.min(Y(c[1]), Y(c[4])), bw, Math.max(1, Math.abs(Y(c[1]) - Y(c[4])))); }
    const lastC = cs.at(-1), yl = Y(lastC[4]); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(L, yl); ctx.lineTo(w - R, yl); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ff7a17'; ctx.fillRect(w - R + 2, yl - 9, R - 4, 18); ctx.fillStyle = '#0a0a0a'; ctx.textAlign = 'left'; ctx.fillText(px(lastC[4]), w - R + 8, yl);
    // the whales in view, and their net pressure per time bucket in the strip on top
    const ws = [...W.values()].filter(x => x.t >= t0 && x.u >= min).sort((a, b) => b.u - a.u), bMs = hours * 60e3, nb = 60, net = new Array(nb).fill(0);
    for (const x of ws) net[Math.min(nb - 1, Math.floor((x.t - t0) / bMs))] += x.side === 'buy' ? x.u : -x.u;
    const mx = Math.max(...net.map(Math.abs), 1), mid = 30, bwid = (w - L - R) / nb;
    ctx.fillStyle = '#7d8187'; ctx.textAlign = 'left'; ctx.fillText('нетен натиск на китовете', L, 8); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.moveTo(L, mid); ctx.lineTo(w - R, mid); ctx.stroke();
    net.forEach((v, i) => { if (!v) return; const hh = Math.abs(v) / mx * 18; ctx.fillStyle = v > 0 ? GREEN : RED; ctx.fillRect(L + i * bwid + 1, v > 0 ? mid - hh : mid, Math.max(1, bwid - 2), hh); });
    const big = Math.max(...ws.map(x => x.u), min * 4);
    for (const x of ws) { const cx = X(x.t), cy = Y(x.p), r = 4 + Math.sqrt(x.u / big) * 20, col = x.side === 'buy' ? GREEN : RED, on = hot && hot.t === x.t && hot.p === x.p;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3); ctx.fillStyle = col + (on ? '66' : '2e'); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = on ? 2.2 : 1.3; ctx.stroke(); ctx.lineWidth = 1;
      if (r > 15) { ctx.fillStyle = '#f2f3f5'; ctx.textAlign = 'center'; ctx.fillText(x.u >= 1e6 ? (x.u / 1e6).toFixed(1).replace('.', ',') + 'М' : Math.round(x.u / 1e3) + 'к', cx, cy); }
      marks.push({ x: cx, y: cy, r, w: x }); }
    panel(ws);
  }
  function panel(ws) {   // totals and the latest orders for the period and size on screen
    const buy = ws.filter(x => x.side === 'buy'), sell = ws.filter(x => x.side === 'sell'), bu = buy.reduce((s, x) => s + x.u, 0), su = sell.reduce((s, x) => s + x.u, 0), tot = bu + su, top = ws[0];
    $('whstats').innerHTML = !ws.length ? `<p class="note" style="display:block">Няма поръчки над ${usd(min)} за последните ${hours} ч.</p>` :
      `<div class="whsum"><b class="${bu >= su ? 'L' : 'S'}">${bu >= su ? '+' : '−'}${usd(Math.abs(bu - su))}</b><span>нетно ${bu >= su ? 'купуват' : 'продават'}</span></div><div class="whbar"><i style="width:${tot ? bu / tot * 100 : 50}%"></i></div>
       <div class="kv"><div><span>Купили · ${buy.length} поръчки</span><b class="L">${usd(bu)}</b></div><div><span>Продали · ${sell.length} поръчки</span><b class="S">${usd(su)}</b></div><div><span>Най-голямата</span><b>${usd(top.u)} · ${top.side === 'buy' ? 'покупка' : 'продажба'}</b></div><div><span>Кога и къде</span><b>${hm(top.t)} · ${px(top.p)}</b></div></div>`;
    const rows = [...ws].sort((a, b) => b.t - a.t).slice(0, 40);
    $('whlist').innerHTML = rows.length ? rows.map(x => `<div class="whr ${x.side === 'buy' ? 'L' : 'S'}"><span>${hm(x.t)}</span><b>${x.side === 'buy' ? 'покупка' : 'продажба'}</b><em>${usd(x.u)}</em><span>${x.q.toLocaleString('bg-BG', { maximumFractionDigits: 1 })} BTC</span><span>${px(x.p)}</span></div>`).join('') : '';
  }
  async function poll() {
    try { const r = await fetch('/whale?since=' + since, { cache: 'no-store' }); if (r.status === 401) return; if (!r.ok) throw new Error('сървър ' + r.status); const d = await r.json(); err = '';
      for (const c of d.candles) C.set(c[0], c); for (const x of d.whale) W.set(x.t + '|' + x.p + '|' + x.q, x); last = d.now; since = d.now - 90e3;
      const cut = d.now - 6.2 * 3600e3; for (const [k, c] of C) if (c[0] < cut) C.delete(k); for (const [k, x] of W) if (x.t < cut) W.delete(k);
      const el = $('whsince'), mins = Math.round((d.now - d.since) / 60e3); el.textContent = mins < 360 ? `записът тече от ${hm(d.since)} (${mins < 60 ? mins + ' мин' : Math.floor(mins / 60) + ' ч ' + mins % 60 + ' мин'})` : 'запис за последните 6 часа';
    } catch (e) { err = 'Няма връзка със сървъра, който записва сделките.'; }
    if (root.classList.contains('on')) draw();
  }
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = null;
    for (const m of marks) { const d = Math.hypot(m.x - mx, m.y - my); if (d <= m.r + 3 && (!best || m.r < best.r)) best = m; }
    const was = hot; hot = best ? best.w : null; if (was !== hot) draw();
    tip.hidden = !hot; if (hot) { tip.innerHTML = `<b class="${hot.side === 'buy' ? 'L' : 'S'}">${hot.side === 'buy' ? 'Покупка' : 'Продажба'} ${usd(hot.u)}</b><span>${hot.q.toLocaleString('bg-BG', { maximumFractionDigits: 2 })} BTC на ${px(hot.p)} · ${new Date(hot.t).toLocaleTimeString('bg-BG')}</span>`; tip.style.left = Math.min(cv.clientWidth - 230, Math.max(6, mx + 14)) + 'px'; tip.style.top = Math.max(6, my - 46) + 'px'; } });
  cv.addEventListener('pointerleave', () => { hot = null; tip.hidden = true; draw(); });
  root.addEventListener('click', e => { const b = e.target.closest('[data-wh],[data-wm]'); if (!b) return; if (b.dataset.wh) hours = +b.dataset.wh; else min = +b.dataset.wm;
    root.querySelectorAll(b.dataset.wh ? '[data-wh]' : '[data-wm]').forEach(x => x.classList.toggle('on', x === b)); try { localStorage.setItem('ams_whale', JSON.stringify({ hours, min })); } catch (e2) {} draw(); });
  try { const s = JSON.parse(localStorage.getItem('ams_whale') || '{}'); if ([1, 3, 6].includes(s.hours)) hours = s.hours; if ([250e3, 500e3, 1e6, 5e6].includes(s.min)) min = s.min; } catch (e) {}
  root.querySelectorAll('[data-wh]').forEach(x => x.classList.toggle('on', +x.dataset.wh === hours)); root.querySelectorAll('[data-wm]').forEach(x => x.classList.toggle('on', +x.dataset.wm === min));
  new ResizeObserver(draw).observe(cv);
  poll(); setInterval(poll, 3000);
}
}
