// AMS терминал - таб „Китове“: големите пазарни поръчки като кръгчета върху 1-минутните свещи,
// нетният им натиск отгоре и списък с последните. За биткойн ги записва сървърът (live.js) и страницата ги чете от /whale;
// за друг инструмент ги записва браузърът, докато страницата е отворена (същият записвач, пуснат от live_view.js).
// За биткойн и Bybit, OKX, Coinbase, Bitget и Binance спот: записва ги сървърът (xwhale.js), а браузърът поема само борса, която сървърът не стига.
{
const root = document.querySelector('.layer[data-l="whale"]'), cv = document.getElementById('whcv');
if (root && cv) {
  const $ = id => document.getElementById(id), ctx = cv.getContext('2d'), tip = $('whtip');
  const usd = v => v >= 1e6 ? (v / 1e6).toLocaleString('bg-BG', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' млн $' : v >= 500 ? Math.round(v / 1e3) + ' хил $' : Math.round(v) + ' $';
  const hm = t => new Date(t).toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' }), px = v => S === SB ? Math.round(v).toLocaleString('bg-BG') : (+v).toLocaleString('bg-BG', { minimumFractionDigits: S.pd, maximumFractionDigits: S.pd });
  const mk = () => ({ C: new Map(), W: new Map(), last: 0, since: 0, full: true, err: '', note: '', base: 250e3, unit: 'BTC', pd: 0 }), SB = mk(); let SX = null, S = SB;   // SB = bitcoin from the server (the whale alerts hang on it), SX = another contract from the browser recorder, S = the one on screen
  let C = SB.C, W = SB.W, last = 0, err = '', hours = 3, span = 3 * 3600e3, off = 0, mult = 2, min = 500e3, hot = null, marks = [], drag = null, geo = null;
  const use = () => { C = S.C; W = S.W; last = S.last; err = S.err; min = S.base * mult; };   // span: how much time is on screen; off: how far back from now its right edge is
  const GREEN = '#0ecb81', RED = '#f6465d';
  // ---------- the other exchanges for BTC (Bybit, OKX, Coinbase, Bitget, Binance spot): the server records them nonstop (xwhale.js, /xwhale).
  // An exchange the server cannot reach (some block cloud servers) is recorded by this browser instead, from the moment the page opens, on a phone too.
  const XW = new Map(), BX = window.AMSX ? window.AMSX.createX() : null, BXon = new Set(); let xsince = 0, xst = {}, xok = false, xfail = 0, xT0 = Date.now(), exf = 'all';
  async function xpoll() {
    try { const r = await fetch('/xwhale?since=' + xsince, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const d = await r.json(); for (const x of d.whale) XW.set(x.k, x);
      xsince = Math.max(0, d.now - 90e3); xst = d.status || {}; xok = true; xfail = 0; xT0 = d.since;
      const cut = d.now - 6.5 * 3600e3; for (const [k, x] of XW) if (x.t < cut) XW.delete(k); }
    catch (e) { xfail++; if (xfail >= 3) { xok = false; xst = {}; } }
    if (!BX) return; const all = Object.keys(window.AMSX.XEX), need = all.filter(ex => !xok || !xst[ex] || (xst[ex].st !== 'на живо' && Date.now() - xT0 > 60e3));   // сървърът не я записва: браузърът поема
    const add = need.filter(ex => !BXon.has(ex)), drop = [...BXon].filter(ex => !need.includes(ex)); if (add.length) { BX.start(add); add.forEach(ex => BXon.add(ex)); } if (drop.length) { BX.stop(drop); drop.forEach(ex => BXon.delete(ex)); }
  }
  xpoll(); setInterval(xpoll, 1000);
  // any other instrument: the same thing on every exchange where it really trades (found by name and price, AMSX.discover), recorded here in the browser
  let XS = null;
  async function startXS(sym, wmin) {
    if (XS) { if (XS.x) XS.x.off(); XS = null; } const me = XS = { sym, x: null, t0: Date.now() };
    try { const A = window.ams, row = (await A.symbols()).find(r => r[0] === sym), ref = A.last(sym) || +((await A.seedTickers()).find(t => t.symbol === sym) || {}).lastPrice || 0; if (!row || !(ref > 0) || !window.AMSX || !window.AMSX.discover) throw new Error('няма цена');
      const m = await window.AMSX.discover(row[1], row[3] === 'COIN', ref); if (XS !== me) return;
      me.x = window.AMSX.createX({ ex: window.AMSX.mkXEX(m), min: wmin, keep: 6.5 * 3600e3 }); me.x.start(); me.t0 = Date.now();
    } catch (e) { if (XS === me) setTimeout(() => { if (XS === me) XS = null; }, 15e3); }   // tried again in 15 s
  }
  const tn = n => window.T ? window.T(n) : n;   // an exchange's name on screen ("Binance спот" is "Binance spot" in English); the filters keep the original
  const xsOn = () => XS && XS.x && S !== SB && XS.sym === S.sym;
  const exList = () => S === SB ? ['Binance', ...Object.keys(window.AMSX ? window.AMSX.XEX : {})] : ['Binance', ...(xsOn() ? Object.keys(XS.x.ex) : [])];
  function exButtons() {   // only the places where the instrument on screen really trades
    const list = exList(), key = list.join('|'); if (exButtons.key === key) return; exButtons.key = key; if (exf !== 'all' && !list.includes(exf)) exf = 'all';
    const g = $('whexf') && $('whexf').querySelector('.tfs'); if (g) g.innerHTML = ['all', ...list].map(n => `<button type="button" class="tf${n === exf ? ' on' : ''}" data-wx="${n}">${n === 'all' ? 'Всички' : tn(n)}</button>`).join('');
  }
  const xall = () => { const a = [...XW.values()]; if (BX) for (const x of BX.whales(0).whale) if (BXon.has(x.ex) && !XW.has(x.k)) a.push(x); return a; };
  const xnote = () => { const srv = Object.keys(xst).filter(ex => xst[ex].st === 'на живо'), br = [...BXon]; return (srv.length ? ` · ${srv.map(tn).join(', ')}: ${tn('денонощно')}` : '') + (br.length ? ` · ${br.map(tn).join(', ')}: от браузъра, докато страницата е отворена` : ''); };
  const exOf = x => x.ex || 'Binance', pool = () => { const a = [...W.values()]; if (S !== SB) return a; return a.concat(xall()).filter(x => exf === 'all' || exOf(x) === exf); };
  const pool2 = () => { if (S === SB) return pool(); const a = [...W.values()]; if (xsOn()) for (const x of XS.x.whales(0).whale) a.push(x); return a.filter(x => exf === 'all' || exOf(x) === exf); };
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); marks = []; use();
    const t1 = (last || Date.now()) - off, t0 = t1 - span, cs =  [...C.values()].filter(c => c[0] >= t0 - 60e3 && c[0] <= t1).sort((a, b) => a[0] - b[0]);
    ctx.font = '10.5px "JetBrains Mono", ui-monospace, monospace'; ctx.textBaseline = 'middle';
    if (cs.length < 2) { ctx.fillStyle = amsC('mute'); ctx.textAlign = 'center'; ctx.font = '13px Inter, sans-serif'; ctx.fillText(err || (S === SB ? 'Чакам данни от сървъра…' : 'Събирам данни от Binance…'), w / 2, h / 2); if (S !== SB) { $('whstats').innerHTML = `<p class="note" style="display:block">${err || 'Събирам данни от Binance…'}</p>`; $('whlist').innerHTML = ''; } return; }
    const L = 8, R = 62, TOP = 58, B = 24, X = t => L + (t - t0) / (t1 + 60e3 - t0) * (w - L - R); geo = { L, R, w, ms: (t1 + 60e3 - t0) / (w - L - R), t0 };
    let lo = Math.min(...cs.map(c => c[3])), hi = Math.max(...cs.map(c => c[2])); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const Y = p => TOP + (hi - p) / (hi - lo) * (h - TOP - B);
    ctx.textAlign = 'left'; for (let k = 0; k <= 5; k++) { const p = lo + (hi - lo) * k / 5, y = Y(p); ctx.strokeStyle = amsA('w', .05); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(w - R, y); ctx.stroke(); ctx.fillStyle = amsC('mute'); ctx.fillText(px(p), w - R + 8, y); }
    const sm = span / 60e3, stepMin = sm <= 25 ? 2 : sm <= 50 ? 5 : sm <= 100 ? 10 : sm <= 220 ? 30 : 60; ctx.textAlign = 'center';
    for (let t = Math.ceil(t0 / (stepMin * 60e3)) * stepMin * 60e3; t <= t1; t += stepMin * 60e3) { ctx.fillStyle = amsC('mute'); ctx.fillText(hm(t), X(t), h - 10); }
    const bw = Math.max(1, (w - L - R) / (span / 60e3) * 0.7);
    for (const c of cs) { const x = X(c[0] + 30e3), up = c[4] >= c[1]; ctx.strokeStyle = ctx.fillStyle = up ? 'rgba(14,203,129,.75)' : 'rgba(246,70,93,.75)'; ctx.beginPath(); ctx.moveTo(x, Y(c[2])); ctx.lineTo(x, Y(c[3])); ctx.stroke(); ctx.fillRect(x - bw / 2, Math.min(Y(c[1]), Y(c[4])), bw, Math.max(1, Math.abs(Y(c[1]) - Y(c[4])))); }
    const lastC = [...C.values()].reduce((a, c) => c[0] > a[0] ? c : a), yl = Math.max(TOP, Math.min(h - B, Y(lastC[4]))); ctx.strokeStyle = amsA('w', .3); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(L, yl); ctx.lineTo(w - R, yl); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = amsC('acc'); ctx.fillRect(w - R + 2, yl - 9, R - 4, 18); ctx.fillStyle = amsC('onacc'); ctx.textAlign = 'left'; ctx.fillText(px(lastC[4]), w - R + 8, yl);
    // the whales in view, and their net pressure per time bucket in the strip on top
    const ws = pool2().filter(x => x.t >= t0 && x.t <= t1 + 60e3 && x.u >= min).sort((a, b) => b.u - a.u), bMs = span / 60, nb = 60, net = new Array(nb).fill(0);
    for (const x of ws) net[Math.max(0, Math.min(nb - 1, Math.floor((x.t - t0) / bMs)))] += x.side === 'buy' ? x.u : -x.u;
    const mx = Math.max(...net.map(Math.abs), 1), mid = 30, bwid = (w - L - R) / nb;
    ctx.fillStyle = amsC('mute'); ctx.textAlign = 'left'; ctx.fillText('нетен натиск на китовете', L, 8); ctx.strokeStyle = amsA('w', .12); ctx.beginPath(); ctx.moveTo(L, mid); ctx.lineTo(w - R, mid); ctx.stroke();
    net.forEach((v, i) => { if (!v) return; const hh = Math.abs(v) / mx * 18; ctx.fillStyle = v > 0 ? GREEN : RED; ctx.fillRect(L + i * bwid + 1, v > 0 ? mid - hh : mid, Math.max(1, bwid - 2), hh); });
    const big = Math.max(...ws.map(x => x.u), min * 4);
    for (const x of ws) { const cx = X(x.t), cy = Y(x.p), r = 4 + Math.sqrt(x.u / big) * 20, col = x.side === 'buy' ? GREEN : RED, on = hot && hot.t === x.t && hot.p === x.p;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3); ctx.fillStyle = col + (on ? '66' : '2e'); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = on ? 2.2 : 1.3; ctx.stroke(); ctx.lineWidth = 1;
      if (r > 15) { ctx.fillStyle = amsC('ink'); ctx.textAlign = 'center'; ctx.fillText(x.u >= 1e6 ? (x.u / 1e6).toFixed(1).replace('.', window.amsDec || ',') + 'М' : Math.round(x.u / 1e3) + 'к', cx, cy); }
      marks.push({ x: cx, y: cy, r, w: x }); }
    panel(ws);
  }
  function panel(ws) {   // totals and the latest orders for the period and size on screen
    const buy = ws.filter(x => x.side === 'buy'), sell = ws.filter(x => x.side === 'sell'), bu = buy.reduce((s, x) => s + x.u, 0), su = sell.reduce((s, x) => s + x.u, 0), tot = bu + su, top = ws[0];
    $('whstats').innerHTML = !ws.length ? `<p class="note" style="display:block">Няма поръчки над ${usd(min)} в този отрязък.</p>` :
      `<div class="whsum"><b class="${bu >= su ? 'L' : 'S'}">${bu >= su ? '+' : '−'}${usd(Math.abs(bu - su))}</b><span>нетно ${bu >= su ? 'купуват' : 'продават'}</span></div><div class="whbar"><i style="width:${tot ? bu / tot * 100 : 50}%"></i></div>
       <div class="kv"><div><span>Купили · ${buy.length} ${buy.length === 1 ? 'поръчка' : 'поръчки'}</span><b class="L">${usd(bu)}</b></div><div><span>Продали · ${sell.length} ${sell.length === 1 ? 'поръчка' : 'поръчки'}</span><b class="S">${usd(su)}</b></div><div><span>Най-голямата</span><b>${usd(top.u)} · ${top.side === 'buy' ? 'покупка' : 'продажба'}</b></div><div><span>Кога и къде</span><b>${hm(top.t)} · ${px(top.p)}</b></div></div>`;
    if ((S === SB || xsOn()) && ws.length && exf === 'all') { const by = new Map(); for (const x of ws) { const o = by.get(exOf(x)) || [0, 0]; o[x.side === 'buy' ? 0 : 1] += x.u; by.set(exOf(x), o); }
      $('whstats').innerHTML += `<div class="nh">По борси</div><div class="whex2">${[...by].sort((p, q) => (q[1][0] + q[1][1]) - (p[1][0] + p[1][1])).map(([n, [b, sl]]) => `<div><span>${tn(n)}</span><b class="${b >= sl ? 'L' : 'S'}">${b >= sl ? '+' : '−'}${usd(Math.abs(b - sl))}</b><small>${usd(b)} / ${usd(sl)}</small></div>`).join('')}</div>`; }
    const rows = [...ws].sort((a, b) => b.t - a.t).slice(0, 40);
    $('whlist').innerHTML = rows.length ? rows.map(x => `<div class="whr ${x.side === 'buy' ? 'L' : 'S'}"><span>${hm(x.t)}</span><b>${x.side === 'buy' ? 'покупка' : 'продажба'}</b><em>${usd(x.u)}<small class="whex">${tn(exOf(x))}</small></em><span>${x.q.toLocaleString('bg-BG', { maximumFractionDigits: 1 })} ${S.unit}</span><span>${px(x.p)}</span></div>`).join('') : '';
  }
  function feed(T, d, alerts) {
    const fresh = !T.full && T.last > 0; if (T.full) { T.C.clear(); T.W.clear(); } for (const c of d.candles) T.C.set(c[0], c);
    for (const x of d.whale) { const k = x.t + '|' + x.p + '|' + x.q; if (alerts && fresh && !T.W.has(k) && x.t > d.now - 60e3) dispatchEvent(new CustomEvent('ams-whale', { detail: x })); T.W.set(k, x); } T.last = d.now;   // new orders also go to the alerts (alerts.js)
    T.full = d.nc > T.C.size || d.nw > T.W.size; T.since = T.full ? 0 : d.now - 90e3;   // the recorder got older data after this page opened: take everything again
    const cut = d.now - 6.5 * 3600e3; for (const [k, c] of T.C) if (c[0] < cut) T.C.delete(k); for (const [k, x] of T.W) if (x.t < cut) T.W.delete(k); T.err = '';
  }
  const lab = v => v >= 1e6 ? (v / 1e6).toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' млн $' : Math.round(v / 1e3) + ' хил $';
  function buttons() {   // the four sizes follow the contract: for BTC from 250 000 $, for a thinner one from less
    if (buttons.base === S.base) return; buttons.base = S.base;
    root.querySelectorAll('[data-wm]').forEach(b => { b.textContent = lab(S.base * (+b.dataset.wm / 250e3)); });
  }
  async function poll() {
    try { const r = await fetch('/whale?since=' + SB.since, { cache: 'no-store' }); if (r.status === 401) return; if (!r.ok) throw new Error('сървър ' + r.status); const d = await r.json(); feed(SB, d, true);
      SB.note = d.since <= d.now - 5.9 * 3600e3 ? 'записва се денонощно · последните 6 часа' : `записва се денонощно · сървърът е рестартиран в ${hm(d.since)}, отпреди това няма запис`;
    } catch (e) { SB.err = 'Няма връзка със сървъра, който записва сделките.'; }
    const sym = (window.ams && window.ams.sym) || 'BTCUSDT', x = window.amsLive && window.amsLive.x, was = S;
    if (sym === 'BTCUSDT' || (window.ams && window.ams.isFx && window.ams.isFx())) { S = SB; SX = null; if (XS) { if (XS.x) XS.x.off(); XS = null; } }   // a currency pair has no big-order tape here: the tab stays on bitcoin
    else { if (!SX || SX.sym !== sym) { SX = mk(); SX.sym = sym; SX.unit = sym.replace(/USD[TC1]?$/, ''); } S = SX;
      if (x && x.sym === sym && x.rec) { try { feed(SX, x.rec.whales(SX.since), false); SX.base = x.wmin; SX.unit = x.unit; SX.pd = x.pd; if (!XS || XS.sym !== sym) startXS(sym, x.wmin);
        SX.note = `записва се в браузъра ти от ${hm(x.t0)}, докато страницата е отворена` + (xsOn() ? ` · ${exList().map(tn).join(', ')}` : ' · търся къде още се търгува…'); } catch (e) { SX.err = 'Данните за този инструмент не се заредиха. Пробвам пак след малко.'; } }
      else { SX.err = x && x.err ? 'Данните за този инструмент не се заредиха. Пробвам пак след малко.' : 'Свързвам се с Binance…'; SX.note = ''; } }
    if (S !== was) { off = 0; hot = null; tip.hidden = true; $('whstats').innerHTML = '<span class="skel">Зареждане…</span>'; $('whlist').innerHTML = ''; } use(); buttons(); $('whsince').textContent = S.note + (S === SB ? xnote() : ''); exButtons(); $('whexf').hidden = S !== SB && !xsOn();
    const sub = $('whsub'), L = exList(); if (sub) sub.textContent = S === SB ? ' · от 12 места: Binance, Bybit, OKX, Coinbase, Bitget, Hyperliquid, Deribit, Kraken, Bitfinex и спота на Binance, Bybit и OKX' : xsOn() ? ` · от ${L.length === 1 ? 'едно място' : L.length + ' места'}: ${L.map(tn).join(', ')}` : ' · търся къде още се търгува…';
    if (window.amsShown ? window.amsShown('whale') : root.classList.contains('on')) draw();
  }
  const MAXB = 6 * 3600e3, clamp = () => { span = Math.max(10 * 60e3, Math.min(MAXB, span)); off = Math.max(0, Math.min(MAXB - span, off)); const b = $('whnow'); if (b) b.hidden = off < 30e3;
    root.querySelectorAll('[data-wh]').forEach(x => x.classList.toggle('on', off < 30e3 && Math.abs(+x.dataset.wh * 3600e3 - span) < 1000)); };
  cv.addEventListener('pointerdown', e => { if (!geo) return; drag = { x: e.clientX, off }; cv.setPointerCapture(e.pointerId); cv.classList.add('grab'); tip.hidden = true; });
  const up = () => { drag = null; cv.classList.remove('grab'); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!geo) return; e.preventDefault(); const r = cv.getBoundingClientRect(), tc = geo.t0 + (e.clientX - r.left - geo.L) * geo.ms, right = (last || Date.now()) - off, f = e.deltaY < 0 ? 0.85 : 1.18, ns = Math.max(10 * 60e3, Math.min(MAXB, span * f));
    const nr = tc + (right - tc) * (ns / span); span = ns; off = (last || Date.now()) - nr; clamp(); draw(); }, { passive: false });   // the time under the pointer stays where it is
  cv.addEventListener('dblclick', () => { off = 0; clamp(); draw(); });
  cv.addEventListener('pointermove', e => { if (drag && geo) { off = drag.off + (e.clientX - drag.x) * geo.ms; clamp(); draw(); return; }
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = null;
    for (const m of marks) { const d = Math.hypot(m.x - mx, m.y - my); if (d <= m.r + 3 && (!best || m.r < best.r)) best = m; }
    const was = hot; hot = best ? best.w : null; if (was !== hot) draw();
    tip.hidden = !hot; if (hot) { tip.innerHTML = `<b class="${hot.side === 'buy' ? 'L' : 'S'}">${hot.side === 'buy' ? 'Покупка' : 'Продажба'} ${usd(hot.u)}</b><span>${hot.q.toLocaleString('bg-BG', { maximumFractionDigits: 2 })} ${S.unit} на ${px(hot.p)} · ${new Date(hot.t).toLocaleTimeString('bg-BG')} · ${tn(exOf(hot))}</span>`; tip.style.left = Math.min(cv.clientWidth - 230, Math.max(6, mx + 14)) + 'px'; tip.style.top = Math.max(6, my - 46) + 'px'; } });
  cv.addEventListener('pointerleave', () => { if (drag) return; hot = null; tip.hidden = true; draw(); });
  root.addEventListener('click', e => { const f = e.target.closest('[data-wx]'); if (!f) return; exf = f.dataset.wx; root.querySelectorAll('[data-wx]').forEach(x => x.classList.toggle('on', x === f)); draw(); });
  root.addEventListener('click', e => { if (e.target.closest('#whnow')) { off = 0; clamp(); draw(); return; } const b = e.target.closest('[data-wh],[data-wm]'); if (!b) return; if (b.dataset.wh) { hours = +b.dataset.wh; span = hours * 3600e3; off = 0; } else { mult = +b.dataset.wm / 250e3; min = S.base * mult; }
    if (b.dataset.wh) clamp(); else root.querySelectorAll('[data-wm]').forEach(x => x.classList.toggle('on', x === b)); try { localStorage.setItem('ams_whale', JSON.stringify({ hours, min: mult * 250e3 })); } catch (e2) {} draw(); });
  try { const s = JSON.parse(localStorage.getItem('ams_whale') || '{}'); if ([1, 3, 6].includes(s.hours)) { hours = s.hours; span = hours * 3600e3; } if ([250e3, 500e3, 1e6, 5e6].includes(s.min)) { mult = s.min / 250e3; min = s.min; } } catch (e) {}
  root.querySelectorAll('[data-wh]').forEach(x => x.classList.toggle('on', +x.dataset.wh === hours)); root.querySelectorAll('[data-wm]').forEach(x => x.classList.toggle('on', +x.dataset.wm === mult * 250e3));
  new ResizeObserver(draw).observe(cv); addEventListener('ams-theme', draw);
  let busy = false; const once = async () => { if (busy) return; busy = true; try { await poll(); } finally { busy = false; } }; once(); setInterval(once, 1000);
}
}
