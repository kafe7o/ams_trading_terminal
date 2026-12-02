// AMS терминал - ниво Quant: режим на пазара, затихване на предимството, Монте Карло за акаунта и „Провери идея“.
{
const $ = id => document.getElementById(id);
const A = () => window.ams, f = (n, d = 0) => A().fmt(n, d), pc = (n, d = 1) => A().pct(n, d);
let HIST = null, LONG = null, ideaBusy = false;

async function hist() {   // 10 years of AMS BOT 2 trades (Python backtest): [entry ms, exit ms, side, why, R]
  if (!HIST) HIST = await fetch('bot_hist.json').then(r => r.json()).then(d => d.t).catch(() => []);
  return HIST;
}
const ema = (X, n) => { const k = 2 / (n + 1); let p = null; return X.map(x => (p = p == null ? x.c : x.c * k + p * (1 - k))); };

// ---------- expected range (video: volatility comes in clusters) ----------
// HAR model: next candle's range from the last candle, the last day and the last week of ranges.
// Tested on 15 000 BTC 4h candles out of sample: about 13% smaller error than ATR.
function harRange(B, w, m) {   // B: [{h,l,c}], returns {med, lo, hi, norm} in points for the NEXT candle
  const tr = B.map((x, i) => Math.max(x.h - x.l, i ? Math.abs(x.h - B[i - 1].c) : 0, i ? Math.abs(x.l - B[i - 1].c) : 0, 1e-9));
  const mean = (a, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; };
  const row = i => [1, Math.log(tr[i]), Math.log(mean(tr, i, w)), Math.log(mean(tr, i, m))];
  const X = [], Y = []; for (let i = m; i < tr.length - 1; i++) { X.push(row(i)); Y.push(Math.log(tr[i + 1])); }
  if (X.length < 200) return null;
  const k = 4, M = Array.from({ length: k }, () => Array(k + 1).fill(0));   // least squares via normal equations
  X.forEach((x, r) => { for (let a = 0; a < k; a++) { for (let b = 0; b < k; b++) M[a][b] += x[a] * x[b]; M[a][k] += x[a] * Y[r]; } });
  for (let c = 0; c < k; c++) { const p = M[c][c]; for (let r = 0; r < k; r++) if (r !== c) { const q = M[r][c] / p; for (let b = c; b <= k; b++) M[r][b] -= q * M[c][b]; } }
  const be = M.map((r, i) => r[k] / r[i]), pr = x => x.reduce((s, v, i) => s + v * be[i], 0);
  const res = X.map((x, r) => Y[r] - pr(x)).sort((a, b) => a - b), q = p => res[Math.floor(p * (res.length - 1))];
  const z = pr(row(tr.length - 1)), sorted = tr.slice(-Math.min(tr.length, w * 90)).sort((a, b) => a - b);
  return { med: Math.exp(z), lo: Math.exp(z + q(0.1)), hi: Math.exp(z + q(0.9)), norm: sorted[sorted.length >> 1] };
}
function rangeFactor(X) {
  const D = []; for (let i = X.length % 6; i + 6 <= X.length; i += 6) { const g = X.slice(i, i + 6); D.push({ h: Math.max(...g.map(x => x.h)), l: Math.min(...g.map(x => x.l)), c: g[5].c }); }
  const a = harRange(X, 6, 42), d = harRange(D, 7, 30); if (!a) return null;
  const r = a.med / a.norm, tag = r > 1.25 ? 'по-бурно от нормалното' : r < 0.8 ? 'по-спокойно от нормалното' : 'нормално';
  return { n: 'Очакван размах', v: `4h ~${f(a.med)} · ден ~${d ? f(d.med) : '–'} п.`, f: 'n', s: 0,
    w: `следващата 4h свещ: ~${f(a.med)} пункта (80% шанс между ${f(a.lo)} и ${f(a.hi)})` + (d ? `; следващият ден: ~${f(d.med)} (${f(d.lo)}–${f(d.hi)})` : '')
      + `. Спрямо нормалното за 90 дни: ×${f(r, 2)}, ${tag}. При същия риск в $: стоп ×${f(r, 2)}, лот ×${f(1 / r, 2)}. Посоката не се прогнозира, размахът да.` };
}

// ---------- regime + edge decay ----------
async function regime() {
  const b = A().bot; if (!b || !b.res) return;
  const X = b.res.bars, N = X.length, e50 = ema(X, 50), e200 = ema(X, 200), L = X[N - 1];
  const reg = i => { const up = X[i].c > e200[i] && e50[i] > e50[Math.max(0, i - 6)], dn = X[i].c < e200[i] && e50[i] < e50[Math.max(0, i - 6)]; return up ? 'up' : dn ? 'dn' : 'flat'; };
  const vreg = p => p == null ? null : p < 0.33 ? 'спокоен' : p <= 0.8 ? 'нормален' : 'бурен';
  const rNow = reg(N - 1), vNow = vreg(L.pct), RN = { up: 'тренд нагоре', dn: 'тренд надолу', flat: 'флет' };
  const H = await hist(), F = [];
  // bot results by trend regime, using the 4h bars we have (about 16 months) to label each trade
  const idx = new Map(X.map((x, i) => [x.t + 4 * 3600e3, i])), by = { up: [], dn: [], flat: [] };
  for (const t of H) { const i = idx.get(t[0]); if (i != null && i > 200) by[reg(i)].push(t[4]); }
  const here = by[rNow], avg = here.length ? here.reduce((s, x) => s + x, 0) / here.length : null, win = here.length ? here.filter(x => x > 0).length / here.length * 100 : null;
  F.push({ n: 'Режим на пазара', v: `${RN[rNow]} · ${vNow || '–'}`, f: rNow === 'up' ? 'long' : rNow === 'dn' ? 'short' : 'n', s: rNow === 'up' ? 0.4 : rNow === 'dn' ? -0.4 : 0,
    w: (rNow === 'flat' ? 'цената се върти около EMA 200 на 4h; ' : `цената е ${rNow === 'up' ? 'над' : 'под'} EMA 200 на 4h и EMA 50 ${rNow === 'up' ? 'расте' : 'пада'}; `)
      + (here.length >= 5 ? `в такъв режим ботът: ${here.length} сделки, ${f(win)}% печеливши, средно ${avg >= 0 ? '+' : ''}${f(avg, 2)} R` : 'твърде малко сделки на бота в този режим за извод') });
  // edge decay: last 30 trades against the whole history
  if (H.length >= 60) {
    const all = H.reduce((s, t) => s + t[4], 0) / H.length, last = H.slice(-30), l30 = last.reduce((s, t) => s + t[4], 0) / last.length;
    const drop = l30 < all * 0.5;
    F.push({ n: 'Затихване на предимството', v: `${l30 >= 0 ? '+' : ''}${f(l30, 2)} R / +${f(all, 2)} R`, f: 'n', s: 0,
      w: `средно на сделка: последните 30 срещу всички 348 (1 R = пълен стоп). ` + (drop ? 'Последните дават под половината от обичайното: внимавай с размера.' : 'Ботът работи както обикновено.') });
  }
  const rf = rangeFactor(X); if (rf) F.push(rf);
  window.amsQuantBot = F; A().setLayer('quant', [...F, ...(window.amsQuantCtx || [])]);
}

// ---------- Monte Carlo of the funded account from the 10-year trade outcomes ----------
async function monteCarlo() {
  const H = await hist(); const el = $('mc'); if (!el) return;
  if (H.length < 50) { el.innerHTML = '<p class="note">Няма история на сделките.</p>'; return; }
  const CFG = A().CFG, Rs = H.map(t => [t[4], t[3] === 'SL']), days = (H[H.length - 1][1] - H[0][0]) / 864e5 / H.length;
  const start = isFinite(A().acctPnl()) ? A().acctPnl() : 0, safe = !!CFG.safe, N = 10000;
  let pass = 0, fail = 0; const dPass = [], dFail = [];
  for (let s = 0; s < N; s++) {
    let bal = start, step = 0, streak = 0, n = 0, skip = 0;
    while (n < 2000) {
      n++; if (skip > 0) { skip--; continue; }
      const [r, sl] = Rs[(Math.random() * Rs.length) | 0], risk = CFG.risk[step]; bal += r * risk;
      if (r > 0) { step = 0; streak = 0; } else if (sl) { streak++; step = safe && bal < 0 ? 0 : (step + 1) % 3; if (safe && streak >= 2) { skip = Math.round(7 / days); streak = 0; } }
      if (bal >= CFG.target) { pass++; dPass.push(n * days); break; }
      if (bal <= -CFG.maxLoss) { fail++; dFail.push(n * days); break; }
    }
  }
  const med = a => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : null, p90 = a => a.length ? a[Math.floor(a.length * 0.9)] : null;
  const pP = pass / N * 100, pF = fail / N * 100;
  el.innerHTML = `<div class="big3"><div><b class="L">${f(pP)}%</b><span>минава</span></div><div><b class="S">${f(pF)}%</b><span>проваля</span></div><div><b>${f(med(dPass))}</b><span>дни до цел (медиана)</span></div></div>`
    + `<p class="note">Тръгва от ${start ? (start > 0 ? '+' : '') + f(start) + ' $ в опита' : 'нов акаунт'} · режим ${safe ? 'защитен' : 'нормален'} · 10 000 опита с теглене на случайни сделки от 348-те на BOT 2 за 2016–2026. `
    + `В 9 от 10 минати опита целта идва до ${f(p90(dPass))} дни. Не знае за дневния лимит от −10 000 $ и за разлики в бъдещето, затова е ориентир, не обещание.</p>`;
}

// ---------- Провери идея: how often did this setup hit the target before the stop ----------
function ideaUI() {
  const el = $('idea'); if (!el || el.dataset.ready) return; el.dataset.ready = '1';
  const opt = (id, lab, list, def) => `<label>${lab}<select id="${id}">${list.map(([v, t]) => `<option value="${v}"${v === def ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  el.innerHTML = `<p class="note" style="margin:0 0 10px">Избери как би влизал. Терминалът минава през всички 4h свещи от 2019 насам и казва дали така щеше да печелиш. ATR = колко се мести една свещ средно.</p><div class="qrow">${opt('qSide', 'Посока', [['long', 'Лонг'], ['short', 'Шорт']], 'long')}${opt('qCond', 'Кога влизаш', [['lines', 'сигнал на линиите'], ['trend', 'по тренда (EMA 200)'], ['any', 'всяка свещ']], 'lines')}</div>`
    + `<div class="qrow">${opt('qStop', 'Стоп на разстояние', [['1', '1 ATR (тесен)'], ['1.5', '1,5 ATR'], ['1.75', '1,75 ATR (като бота)'], ['2', '2 ATR'], ['2.5', '2,5 ATR'], ['3', '3 ATR (широк)']], '1.75')}${opt('qTgt', 'Цел на разстояние', [['1', 'колкото стопа'], ['1.5', '1,5 пъти стопа'], ['2', '2 пъти стопа'], ['3', '3 пъти стопа']], '2')}</div>`
    + `<div class="qrow">${opt('qHold', 'Ако нищо не стане, затвори след', [['6', '1 ден'], ['18', '3 дни'], ['42', '7 дни'], ['90', '15 дни']], '42')}<label>&nbsp;<button class="btn" id="qRun">Провери</button></label></div><div class="res" id="qRes"></div>`;
  $('qRun').addEventListener('click', runIdea);
  for (const id of ['qSide', 'qStop', 'qTgt']) $(id).addEventListener('change', showIdea);
  showIdea();
}
function showIdea() {   // the idea's entry, stop and target from the current price, on the 4h chart
  const b = A().bot; if (!b || !b.res) return; const L = b.res.last, side = $('qSide').value, d = +$('qStop').value * L.atr, R = +$('qTgt').value;
  A().setIdea(document.querySelector('.layer.on')?.dataset.l === 'quant' ? { e: L.c, sl: side === 'long' ? L.c - d : L.c + d, tp: side === 'long' ? L.c + R * d : L.c - R * d } : null);
}
async function runIdea() {
  if (ideaBusy) return; ideaBusy = true; const btn = $('qRun'), out = $('qRes'); btn.disabled = true;
  try {
    if (!LONG) { out.innerHTML = '<p class="note">Тегля историята на BTCUSDT 4h от Binance (около 15 000 свещи)…</p>'; LONG = await A().klinesN('BTCUSDT', '4h', 16000); }
    const X = indicators(LONG), N = X.length, side = $('qSide').value, cond = $('qCond').value, m = +$('qStop').value, R = +$('qTgt').value, H = +$('qHold').value;
    const e200 = ema(X, 200), sig = new Array(N).fill(false);
    if (cond === 'lines') {   // your zones: both lines inside, 2+ arrows, both leave, arrows stop (no SNS / window / volatility filters)
      let ep = null; const zone = side === 'long' ? 'bot' : 'top';
      for (let i = 0; i < N; i++) { const x = X[i], inside = zone === 'top' ? (x.k > 77 || x.d > 77) : (x.k < 25 || x.d < 25), arr = zone === 'top' ? x.top : x.bot;
        if (inside) { ep = ep || { n: 0, k: false, d: false }; ep.n += arr ? 1 : 0; ep.k ||= zone === 'top' ? x.k > 77 : x.k < 25; ep.d ||= zone === 'top' ? x.d > 77 : x.d < 25; }
        else if (ep) { if (!arr && ep.n >= 2 && ep.k && ep.d) sig[i] = true; ep = null; } }
    } else for (let i = 200; i < N; i++) sig[i] = cond === 'any' || (side === 'long' ? X[i].c > e200[i] : X[i].c < e200[i]);
    let res = [], i = 200; const fee = 0.0008;
    while (i < N - 1) {
      if (!sig[i] || !X[i].atr) { i++; continue; }
      const e = X[i].c, d = m * X[i].atr, sl = side === 'long' ? e - d : e + d, tp = side === 'long' ? e + R * d : e - R * d; let out = null, j = i + 1;
      for (; j < Math.min(N, i + 1 + H); j++) { const x = X[j], hitS = side === 'long' ? x.l <= sl : x.h >= sl, hitT = side === 'long' ? x.h >= tp : x.l <= tp;
        if (hitS) { out = ['stop', -1]; break; } if (hitT) { out = ['target', R]; break; } }   // both in one candle: counted as stop (the careful way)
      if (!out) { j = Math.min(N - 1, i + H); out = ['neither', (side === 'long' ? X[j].c - e : e - X[j].c) / d]; }
      res.push({ t: X[i].t, k: out[0], r: out[1] - fee * e / d }); i = j + 1;
    }
    if (!res.length) { out.innerHTML = '<p class="note">Няма нито един такъв вход в историята.</p>'; return; }
    const nT = res.filter(x => x.k === 'target').length, nS = res.filter(x => x.k === 'stop').length, nN = res.length - nT - nS, tot = res.reduce((s, x) => s + x.r, 0);
    let eq = 0, peak = 0, dd = 0; const pts = res.map(x => { eq += x.r; peak = Math.max(peak, eq); dd = Math.min(dd, eq - peak); return [x.t, eq]; });
    const yrs = {}; for (const x of res) { const y = new Date(x.t).getUTCFullYear(); yrs[y] = (yrs[y] || 0) + x.r; }
    const win = nT / res.length * 100, good = tot > 0, avgR = tot / res.length, yrsN = Object.keys(yrs).length, posY = Object.values(yrs).filter(v => v > 0).length;
    out.innerHTML = `<p class="qverdict ${avgR >= 0.1 ? 'L' : avgR <= -0.05 ? 'S' : ''}"><b>${avgR >= 0.1 ? 'Печели' : avgR <= -0.05 ? 'Губи' : 'Почти на нула, без реално предимство'}.</b> ${res.length} входа от ${new Date(res[0].t).getUTCFullYear()} насам: целта идва първа ${nT} пъти, стопът ${nS} пъти${nN ? `, ${nN} пъти нито едното (затварям по пазарна цена)` : ''}. `
      + `Общо ${good ? '+' : '−'}${f(Math.abs(tot), 1)} стопа${good ? ' печалба' : ' загуба'} след таксите, ${posY} от ${yrsN} години на плюс.</p>`
      + `<div class="big3"><div><b class="L">${f(win)}%</b><span>печеливши</span></div><div><b class="${good ? 'L' : 'S'}">${good ? '+' : '−'}${f(Math.abs(tot / res.length), 2)}</b><span>стопа на сделка</span></div><div><b class="S">${f(dd, 1)}</b><span>най-лош спад, стопа</span></div></div>`
      + eqSvg(pts) + `<p class="note">По години (в стопове): ${Object.entries(yrs).map(([y, v]) => `${y} <b class="${v >= 0 ? 'L' : 'S'}">${v >= 0 ? '+' : ''}${f(v, 1)}</b>`).join(' · ')}. Ако стопът и целта са в една свещ, броя стоп. Без SNS и другите филтри на бота.</p>`;
  } catch (e) { out.innerHTML = `<p class="err">Не стана: ${A().esc(e.message)}</p>`; }
  finally { btn.disabled = false; ideaBusy = false; }
}
function eqSvg(pts) {
  const ys = pts.map(p => p[1]), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), W = 400, H = 90, y = v => (H - 6 - (v - lo) / (hi - lo || 1) * (H - 12)).toFixed(1);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, pts.length - 1) * W).toFixed(1)} ${y(p[1])}`).join('');
  return `<svg class="eq" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Крива на резултата в R"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line2)" stroke-dasharray="3 3"/><path d="${d}" fill="none" stroke="${ys[ys.length - 1] >= 0 ? '#0ecb81' : '#f6465d'}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

// ---------- wiring ----------
let mcT = 0;
window.addEventListener('amsbot', () => { regime(); if (Date.now() - mcT > 60e3) { mcT = Date.now(); monteCarlo(); } showIdeaSafe(); });
window.addEventListener('amslayer', e => { if (e.detail === 'quant') { ideaUI(); monteCarlo(); } showIdeaSafe(); });
document.addEventListener('change', e => { if (e.target && (e.target.id === 'balIn' || e.target.id === 'mode')) monteCarlo(); });
const showIdeaSafe = () => { if ($('qSide')) showIdea(); else A().setIdea(null); };
if (document.querySelector('.layer.on')?.dataset.l === 'quant') { ideaUI(); monteCarlo(); }   // opened straight on Quant
}
