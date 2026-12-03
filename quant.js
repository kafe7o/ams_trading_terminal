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
async function monteCarlo() {   // after Thomas (deltatrendtrading): draw the trades in runs of 5 in a row, so losing streaks stay as they really came, and count the daily loss limit
  const H = await hist(); const el = $('mc'); if (!el) return;
  if (H.length < 50) { el.innerHTML = '<p class="note">Няма история на сделките.</p>'; return; }
  const CFG = A().CFG, DAY = CFG.dailyLoss || 10000, T = H.map(t => ({ r: t[3] === 'SL' ? Math.max(-1, t[4]) : t[4], sl: t[3] === 'SL', d: Math.floor(t[1] / 864e5) })), days = (H[H.length - 1][1] - H[0][0]) / 864e5 / H.length;
  const start = isFinite(A().acctPnl()) ? A().acctPnl() : 0, safe = !!CFG.safe, N = 10000, L = 5;
  const run = (runs, daily) => { let pass = 0, fail = 0, fDay = 0; const dPass = [];
    for (let s = 0; s < N; s++) {
      let bal = start, step = 0, streak = 0, n = 0, skip = 0, q = [], qi = 0, dayPnl = 0;
      while (n < 2000) {
        if (qi >= q.length) { if (runs) { const i0 = (Math.random() * (T.length - L + 1)) | 0; q = T.slice(i0, i0 + L); } else q = [T[(Math.random() * T.length) | 0]]; qi = 0; }
        const t = q[qi++]; n++; if (skip > 0) { skip--; continue; }
        const pnl = t.r * CFG.risk[step]; bal += pnl; dayPnl = runs && qi > 1 && t.d === q[qi - 2].d ? dayPnl + pnl : pnl;   // two trades closed the same day count together
        if (daily && dayPnl <= -DAY) { fail++; fDay++; break; }
        if (t.r > 0) { step = 0; streak = 0; } else if (t.sl) { streak++; step = safe && bal < 0 ? 0 : (step + 1) % 3; if (safe && streak >= 2) { skip = Math.round(7 / days); streak = 0; } }
        if (bal >= CFG.target) { pass++; dPass.push(n * days); break; }
        if (bal <= -CFG.maxLoss) { fail++; break; }
      }
    }
    return { pP: pass / N * 100, pF: fail / N * 100, pD: fDay / N * 100, dPass };
  };
  const now = run(true, true), old = run(false, false);
  const med = a => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : null, p90 = a => a.length ? a[Math.floor(a.length * 0.9)] : null;
  const big = H.filter(t => t[3] === 'SL' && -t[4] * CFG.risk[2] > DAY).length, nSl = H.filter(t => t[3] === 'SL').length;   // the old history, before the lot counted the fees
  el.innerHTML = `<div class="big3"><div><b class="L">${f(now.pP)}%</b><span>минава</span></div><div><b class="S">${f(now.pF)}%</b><span>проваля</span></div><div><b>${f(med(now.dPass))}</b><span>дни до цел (медиана)</span></div></div>`
    + `<p class="note">Тръгва от ${start ? (start > 0 ? '+' : '') + f(start) + ' $ в опита' : 'нов акаунт'} · режим ${safe ? 'защитен' : 'нормален'} · 10 000 опита. Сделките се теглят по 5 поред, както са дошли, за да останат сериите от загуби такива, каквито са били. `
    + `В 9 от 10 минати опита целта идва до ${f(p90(now.dPass))} дни.</p>`
    + `<div class="kv"><div><span>Провал от дневния лимит ${f(DAY)} $</span><b class="${now.pD >= 1 ? 'S' : ''}">${f(now.pD, 1)}%</b></div><div><span>По стария начин (без серии и дневен лимит)</span><b>${f(old.pP)}% минава</b></div></div>`
    + (big ? `<p class="note">В старата история ${big} от ${nSl} стопа са излезли малко над 1R заради таксите, а на трета стъпка всеки такъв би минал дневния лимит. Ботът вече смята лота така, че стопът заедно с таксите да е точно ${f(CFG.risk[0])} / ${f(CFG.risk[1])} / ${f(CFG.risk[2])} $, и така е симулиран и тук.</p>` : '');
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
      + trust(res.map(x => x.r), 'стопове') + eqSvg(pts) + `<p class="note">По години (в стопове): ${Object.entries(yrs).map(([y, v]) => `${y} <b class="${v >= 0 ? 'L' : 'S'}">${v >= 0 ? '+' : ''}${f(v, 1)}</b>`).join(' · ')}. Ако стопът и целта са в една свещ, броя стоп. Без SNS и другите филтри на бота.</p>`;
  } catch (e) { out.innerHTML = `<p class="err">Не стана: ${A().esc(e.message)}</p>`; }
  finally { btn.disabled = false; ideaBusy = false; }
}
function eqSvg(pts) {
  const ys = pts.map(p => p[1]), lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), W = 400, H = 90, y = v => (H - 6 - (v - lo) / (hi - lo || 1) * (H - 12)).toFixed(1);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, pts.length - 1) * W).toFixed(1)} ${y(p[1])}`).join('');
  return `<svg class="eq" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Крива на резултата в R"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line2)" stroke-dasharray="3 3"/><path d="${d}" fill="none" stroke="${ys[ys.length - 1] >= 0 ? '#0ecb81' : '#f6465d'}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

// ---------- statistics: how far a result can be trusted (Thomas: standard error and sample size) ----------
const ZQ = 1.96, sg = (v, d = 2) => (v >= 0 ? '+' : '−') + f(Math.abs(v), d);
const wilson = (k, n) => { if (!n) return [0, 0]; const p = k / n, d = 1 + ZQ * ZQ / n, c = (p + ZQ * ZQ / (2 * n)) / d, h = ZQ * Math.sqrt(p * (1 - p) / n + ZQ * ZQ / (4 * n * n)) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; };
const meanCI = a => { const n = a.length, m = a.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1)), h = ZQ * sd / Math.sqrt(n); return { n, m, sd, lo: m - h, hi: m + h }; };
const ncdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
function trust(Rs, unit = 'R') {   // win rate and result per trade with their 95% ranges, and a plain verdict
  const n = Rs.length; if (n < 2) return '';
  const k = Rs.filter(r => r > 0).length, [wl, wh] = wilson(k, n), c = meanCI(Rs), need = Math.ceil((ZQ * c.sd / Math.max(Math.abs(c.m), 0.02)) ** 2);
  const say = c.lo > 0 ? ['L', 'Предимството е истинско: дори долният край на диапазона е над нулата.'] : c.hi < 0 ? ['S', 'Губи: дори горният край на диапазона е под нулата.'] : ['', `Още не може да се каже дали печели: диапазонът минава през нулата. При този резултат трябват около ${f(need)} сделки, а има ${f(n)}.`];
  return `<div class="kv"><div><span>Печеливши, 95% диапазон</span><b>${f(k / n * 100)}% <small>(${f(wl * 100)}–${f(wh * 100)}%)</small></b></div><div><span>На сделка в ${unit}, 95% диапазон</span><b>${sg(c.m)} <small>(${sg(c.lo)} до ${sg(c.hi)})</small></b></div></div><p class="qverdict ${say[0]}">${say[1]}</p>`;
}
async function trustBot() {
  const el = $('qtrust'); if (!el) return; const H = await hist(); if (H.length < 20) { el.innerHTML = '<p class="note">Няма история на сделките.</p>'; return; }
  const all = H.map(t => t[4]), cut = H[H.length - 1][1] - 2 * 365 * 864e5, rec = H.filter(t => t[1] >= cut).map(t => t[4]);
  el.innerHTML = `<p class="note" style="margin:0 0 8px">Всички ${f(all.length)} сделки на бота от ${new Date(H[0][0]).getUTCFullYear()} насам. Диапазонът е къде е истинският резултат с 95% сигурност: колкото по-малко сделки, толкова е по-широк.</p>` + trust(all)
    + (rec.length >= 10 ? `<p class="note" style="margin:12px 0 6px"><b>Последните 2 години</b> · ${f(rec.length)} сделки</p>` + trust(rec) : '');
}

// ---------- 3. where the options expect BTC: probability at each expiry (Breeden-Litzenberger, as in Thomas's videos) ----------
function probs() {
  const el = $('qprob'), o = A().optB; if (!el) return; if (!o) { el.innerHTML = '<p class="note">Чакам опциите на Binance…</p>'; return; }
  const S = A().isBTC() && A().mark ? A().mark : o.S, now = Date.now(), list = o.near.filter(([, t]) => t - now > 6 * 3600e3).slice(0, 3);
  const cols = list.map(([e, t]) => { const T = (t - now) / 31536e6, sm = o.marks.filter(m => m.symbol.startsWith('BTC-' + e + '-') && +m.markIV > 0).map(m => { const p = m.symbol.split('-'); return { k: +p[2], c: p[3] === 'C', iv: +m.markIV }; });
    const pts = [...new Set(sm.map(x => x.k))].sort((a, b) => a - b).map(k => { const x = sm.find(y => y.k === k && y.c === k >= S) || sm.find(y => y.k === k); return [k, x.iv]; });   // the out-of-the-money side of each strike: the one that trades
    if (pts.length < 4) return null;
    const vol = K => { if (K <= pts[0][0]) return pts[0][1]; if (K >= pts[pts.length - 1][0]) return pts[pts.length - 1][1]; let i = 1; while (pts[i][0] < K) i++; const [k0, v0] = pts[i - 1], [k1, v1] = pts[i]; return v0 + (v1 - v0) * (K - k0) / (k1 - k0); };
    const call = K => { const sd = vol(K) * Math.sqrt(T), d1 = (Math.log(S / K) + sd * sd / 2) / sd; return S * ncdf(d1) - K * ncdf(d1 - sd); };
    const above = K => { const h = S * 0.0025; return Math.min(1, Math.max(0, (call(K - h) - call(K + h)) / (2 * h))); };   // the slope of the call price across strikes = the market's chance to finish above
    const at = p => { let lo = S * 0.3, hi = S * 3; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (above(m) > p) lo = m; else hi = m; } return (lo + hi) / 2; };
    return { e, T, above, mid: at(0.5), r68: [at(0.84), at(0.16)] }; }).filter(Boolean);
  if (!cols.length) { el.innerHTML = '<p class="note">Няма достатъчно опции за падежите напред.</p>'; return; }
  const lv = [['−10%', S * 0.9, -1], ['−5%', S * 0.95, -1], ['−2500 пункта', S - 2500, -1], ['+2500 пункта', S + 2500, 1], ['+5%', S * 1.05, 1], ['+10%', S * 1.1, 1]];
  const day = e => e.slice(4, 6) + '.' + e.slice(2, 4), pr = v => f(v * 100) + '%';
  el.innerHTML = `<table class="qt"><thead><tr><th>Цената на падежа</th>${cols.map(c => `<th>${day(c.e)}<small>${c.T * 365 < 1.5 ? f(c.T * 8760) + ' ч' : f(c.T * 365) + ' д'}</small></th>`).join('')}</tr></thead><tbody>`
    + lv.map(([n, K, s]) => `<tr><td>${s < 0 ? 'под' : 'над'} ${f(K)} <small>${n}</small></td>${cols.map(c => { const p = s < 0 ? 1 - c.above(K) : c.above(K); return `<td class="${p >= 0.3 ? (s < 0 ? 'S' : 'L') : ''}">${pr(p)}</td>`; }).join('')}</tr>`).join('')
    + `<tr class="sum"><td>Средата</td>${cols.map(c => `<td>${f(c.mid)}</td>`).join('')}</tr><tr class="sum"><td>2 от 3 пъти между</td>${cols.map(c => `<td>${f(c.r68[0])}–<wbr>${f(c.r68[1])}</td>`).join('')}</tr></tbody></table>`
    + `<p class="note">Смята се от цените на опциите на BTC в Binance при цена ${f(S)}: това е какво е заложил пазарът, не прогноза. Шансът цената само да докосне нивото преди падежа е около два пъти по-голям от шанса да е отвъд него на падежа.</p>`;
}

// ---------- 4. volatility forecast: GARCH(1,1) on the daily candles (Thomas: forecast the move before placing the stop) ----------
let GA = null;
async function garch() {
  const el = $('qgarch'); if (!el) return;
  if (!GA || Date.now() - GA.at > 600e3) {
    try { const k = await A().bn('/fapi/v1/klines?symbol=BTCUSDT&interval=1d&limit=1000'), c = k.filter(x => x[6] < Date.now()).map(x => +x[4]), r = c.slice(1).map((v, i) => Math.log(v / c[i]));
      const m = r.reduce((a, x) => a + x, 0) / r.length, e = r.map(x => x - m), V = e.reduce((a, x) => a + x * x, 0) / e.length; let best = null;
      for (let a = 0.02; a <= 0.3; a += 0.01) for (let b = 0.5; b <= 0.98; b += 0.01) { if (a + b >= 0.995) continue; const w = V * (1 - a - b); let h = V, ll = 0; for (const x of e) { ll -= Math.log(h) + x * x / h; h = w + a * x * x + b * h; } if (!best || ll > best.ll) best = { a, b, w, ll, h }; }
      GA = { at: Date.now(), V, ...best, rv30: Math.sqrt(e.slice(-30).reduce((s, x) => s + x * x, 0) / 30) }; }
    catch (err) { el.innerHTML = `<p class="err">Дневните свещи не се заредиха: ${A().esc(err.message || err)}.</p>`; return; } }
  const { V, a, b, h, rv30 } = GA, p = a + b, sum = n => { let s = 0; for (let i = 0; i < n; i++) s += V + Math.pow(p, i) * (h - V); return s; };
  const S = A().isBTC() && A().mark ? A().mark : null, d1 = Math.sqrt(h), w1 = Math.sqrt(sum(7)), m30 = Math.sqrt(sum(30) / 30 * 365) * 100, lr = Math.sqrt(V * 365) * 100, half = Math.log(0.5) / Math.log(p);
  const move = (sd, pts) => S ? f(2 * (1 - ncdf(pts / (S * sd))) * 100) + '%' : '–';
  el.innerHTML = `<div class="big3"><div><b>±${f(d1 * 100, 2)}%</b><span>утре${S ? ' · ±' + f(S * d1) + ' $' : ''}</span></div><div><b>±${f(w1 * 100, 1)}%</b><span>за 7 дни${S ? ' · ±' + f(S * w1) + ' $' : ''}</span></div><div><b>${f(m30)}%</b><span>годишно, следващите 30 дни</span></div></div>`
    + `<div class="kv"><div><span>Обичайно ниво (годишно)</span><b>${f(lr)}%</b></div><div><span>Реална за последните 30 дни</span><b>${f(rv30 * Math.sqrt(365) * 100)}%</b></div><div><span>Ход от 2500 пункта за ден</span><b>${move(d1, 2500)}</b></div><div><span>Ход от 2500 пункта за седмица</span><b>${move(w1, 2500)}</b></div></div>`
    + `<p class="note">GARCH гледа колко е мърдал BTC последните дни и колко бързо се връща към обичайното: сега е ${d1 * d1 > V ? 'над' : 'под'} обичайното и по модела половината от разликата изчезва за около ${f(half)} дни. Шансът за ход от 2500 пункта е за затваряне на деня или седмицата толкова далеч, в която и да е посока; само докосването е по-честo.</p>`;
}

// ---------- 5. do the ICT zones work on BTC? every FVG and order block since 2019 against a random entry (Thomas coded the same on Nasdaq) ----------
let ICTR = null, ictBusy = false;
async function ictCheck() {
  const el = $('qict'); if (!el) return; if (ICTR) { el.innerHTML = ICTR; return; } if (ictBusy) return; ictBusy = true;
  try { if (!LONG) { el.innerHTML = '<p class="note">Тегля историята на BTCUSDT 4h от Binance (около 15 000 свещи)…</p>'; LONG = await A().klinesN('BTCUSDT', '4h', 16000); }
    const B = LONG, X = indicators(B), N = B.length, HZ = 30, tests = { 'FVG · бича': [], 'FVG · меча': [], 'Order block · бичи': [], 'Order block · мечи': [] }, base = { bull: [], bear: [] };
    const res = (j, e, dir, at) => { if (!(at > 0)) return null; const up = e + at, dn = e - at; for (let k = j + 1; k < Math.min(N, j + 1 + HZ); k++) { const x = B[k], hu = x.h >= up, hd = x.l <= dn; if (hu && hd) return null; if (hu) return dir === 'bull'; if (hd) return dir === 'bear'; } return null; };   // 1 ATR in its direction before 1 ATR against
    const touch = (from, dir, edge) => { for (let j = from; j < Math.min(N - 1, from + 120); j++) if (dir === 'bull' ? B[j].l <= edge : B[j].h >= edge) return j; return -1; };
    const add = (key, z) => { const j = touch(z.from, z.dir, z.dir === 'bull' ? z.top : z.bot); if (j < 0) return; const r = res(j, z.dir === 'bull' ? z.top : z.bot, z.dir, X[j].atr); if (r != null) tests[key].push(r); };
    for (let i = 200; i < N - 2; i++) { const P = B[i - 1], Q = B[i + 1], at = X[i + 1].atr;
      if (Q.l > P.h && Q.l - P.h >= 0.2 * at) add('FVG · бича', { dir: 'bull', from: i + 2, bot: P.h, top: Q.l });
      if (Q.h < P.l && P.l - Q.h >= 0.2 * at) add('FVG · меча', { dir: 'bear', from: i + 2, bot: Q.h, top: P.l }); }
    for (let j = 210; j < N - 1; j++) { const x = B[j], at = X[j].atr; let hi = -Infinity, lo = Infinity; for (let k = j - 10; k < j; k++) { hi = Math.max(hi, B[k].h); lo = Math.min(lo, B[k].l); }   // the same order block the ICT tab draws
      const up = x.c > hi && x.c - x.o > 0.8 * at, dn = x.c < lo && x.o - x.c > 0.8 * at; if (!up && !dn) continue;
      for (let k = j - 1; k >= j - 6; k--) { const y = B[k]; if (up && y.c < y.o) { add('Order block · бичи', { dir: 'bull', from: j + 1, bot: y.l, top: y.h }); break; } if (dn && y.c > y.o) { add('Order block · мечи', { dir: 'bear', from: j + 1, bot: y.l, top: y.h }); break; } } }
    for (let i = 200; i < N - 1; i += 3) { for (const d of ['bull', 'bear']) { const r = res(i, B[i].c, d, X[i].atr); if (r != null) base[d].push(r); } }
    const bp = d => base[d].filter(Boolean).length / base[d].length;
    const rows = Object.entries(tests).map(([k, a]) => { const d = /бич/.test(k) ? 'bull' : 'bear', n = a.length, w = a.filter(Boolean).length, [lo, hi] = wilson(w, n), b0 = bp(d);
      const v = n < 30 ? ['', 'малко случаи'] : lo > b0 ? ['L', 'работи'] : hi < b0 ? ['S', 'по-зле от случайно'] : ['', 'няма предимство'];
      return `<tr><td>${k}</td><td>${f(n)}</td><td>${n ? f(w / n * 100) + '%' : '–'} <small>(${f(lo * 100)}–${f(hi * 100)})</small></td><td>${f(b0 * 100)}%</td><td class="${v[0]}">${v[1]}</td></tr>`; }).join('');
    ICTR = `<table class="qt"><thead><tr><th>Зона</th><th>Случаи</th><th>Проработила</th><th>Случаен вход</th><th>Извод</th></tr></thead><tbody>${rows}</tbody></table>`
      + `<p class="note">Всяка зона на 4h от ${new Date(B[200].t).getUTCFullYear()} насам, със същото правило като таба ICT. „Проработила“ значи, че когато цената се е върнала в зоната, е стигнала 1 ATR в посоката ѝ преди 1 ATR срещу нея (в рамките на 5 дни). Сравнено е със случаен вход в същата посока. В скобите е 95% диапазонът: ако в него влиза и случайният вход, зоната не дава предимство.</p>`;
    el.innerHTML = ICTR;
  } catch (e) { el.innerHTML = `<p class="err">Не стана: ${A().esc(e.message || e)}</p>`; }
  finally { ictBusy = false; }
}

// ---------- 6. order flow imbalance at the best bid and ask, live (Cont, Kukanov and Stoikov, 2011) ----------
let ofiWs = null, ofiAt = 0, ofiPrev = null; const OFI = [];   // one bucket per second: [sec, e, mid, depth sum, n]
function ofiOpen() { let ws; try { ws = new WebSocket('wss://fstream.binance.com/public/stream?streams=btcusdt@bookTicker'); } catch (e) { return; } ofiWs = ws; ofiAt = Date.now(); ofiPrev = null;
  ws.onmessage = ev => { if (ws !== ofiWs) return; let d; try { d = JSON.parse(ev.data).data; } catch (e) { return; } if (!d) return; ofiAt = Date.now();
    const b = +d.b, B = +d.B, a = +d.a, Q = +d.A, p = ofiPrev; ofiPrev = { b, B, a, Q }; if (!p) return;
    const e = (b >= p.b ? B : 0) - (b <= p.b ? p.B : 0) - (a <= p.a ? Q : 0) + (a >= p.a ? p.Q : 0), sec = Math.floor((d.T || Date.now()) / 1000);   // what was added on the bid minus what was added on the ask
    let x = OFI[OFI.length - 1]; if (!x || x[0] !== sec) { x = [sec, 0, 0, 0, 0]; OFI.push(x); if (OFI.length > 900) OFI.shift(); } x[1] += e; x[2] = (a + b) / 2; x[3] += (B + Q) / 2; x[4]++; };
  ws.onclose = ws.onerror = () => { if (ws === ofiWs) ofiWs = null; }; }
function ofiDraw() {
  const el = $('qofi'); if (!el) return; const now = Math.floor(Date.now() / 1000);
  if (OFI.length < 3) { el.innerHTML = '<p class="note">Свързвам се с потока на най-добрата цена в Binance…</p>'; return; }
  const win = s => { const a = OFI.filter(x => x[0] > now - s); if (a.length < 2) return null; const e = a.reduce((t, x) => t + x[1], 0), dep = a.reduce((t, x) => t + x[3], 0) / a.reduce((t, x) => t + x[4], 0); return { e, z: e / (dep || 1), dp: a[a.length - 1][2] - a[0][2] }; };
  const bar = (n, s) => { const w = win(s); if (!w) return `<div class="ofr"><span>${n}</span><i></i><b>–</b></div>`; const v = Math.tanh(w.z / 4), pc = Math.abs(v) * 50;
    return `<div class="ofr"><span>${n}</span><i><em class="${v >= 0 ? 'L' : 'S'}" style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${pc}%"></em></i><b class="${w.e >= 0 ? 'L' : 'S'}">${sg(w.e, 1)} BTC</b><small>цена ${sg(w.dp, 1)} $</small></div>`; };
  const g = []; for (let s = now - 600; s < now; s += 10) { const a = OFI.filter(x => x[0] >= s && x[0] < s + 10); if (a.length >= 5) g.push([a.reduce((t, x) => t + x[1], 0), a[a.length - 1][2] - a[0][2]]); }   // 10-second pieces: does the imbalance explain the move?
  let r2 = null; if (g.length >= 20) { const mx = g.reduce((t, x) => t + x[0], 0) / g.length, my = g.reduce((t, x) => t + x[1], 0) / g.length; let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of g) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; } r2 = sxx && syy ? sxy * sxy / (sxx * syy) : 0; }
  el.innerHTML = bar('10 секунди', 10) + bar('1 минута', 60) + bar('5 минути', 300)
    + `<p class="note">Зелено: купувачите добавят на най-добрата цена или вдигат цената, по-бързо отколкото продавачите. Червено: обратното. ${r2 == null ? 'След около 4 минути тук ще излезе и доколко дисбалансът обяснява движението сега.' : `През последните 10 минути дисбалансът обяснява <b>${f(r2 * 100)}%</b> от движението на цената на всеки 10 секунди${r2 >= 0.3 ? ': сега книгата води цената' : r2 < 0.1 ? ': сега цената се движи от друго (сделки, новини)' : ''}.`} Записва се, докато този таб е отворен.</p>`;
}
setInterval(() => { const shown = (window.amsShown ? window.amsShown('quant') : document.querySelector('.layer.on')?.dataset.l === 'quant') && !document.hidden;
  if (ofiWs && (!shown || Date.now() - ofiAt > 20e3)) { const w = ofiWs; ofiWs = null; try { w.close(); } catch (e) {} if (!shown) OFI.length = 0; }
  if (shown && !ofiWs) ofiOpen(); if (shown) ofiDraw(); }, 1000);

// ---------- wiring ----------
let mcT = 0;
const qShown = () => document.querySelector('.layer.on')?.dataset.l === 'quant' || (window.amsShown && window.amsShown('quant'));
window.addEventListener('amsbot', () => { regime(); if (Date.now() - mcT > 60e3) { mcT = Date.now(); monteCarlo(); } showIdeaSafe(); if (qShown()) { probs(); garch(); } });
const qOpen = () => { ideaUI(); monteCarlo(); trustBot(); probs(); garch(); ictCheck(); };
window.addEventListener('amslayer', e => { if (e.detail === 'quant') qOpen(); showIdeaSafe(); });
document.addEventListener('change', e => { if (e.target && (e.target.id === 'balIn' || e.target.id === 'mode')) monteCarlo(); });
const showIdeaSafe = () => { if ($('qSide')) showIdea(); else A().setIdea(null); };
if (document.querySelector('.layer.on')?.dataset.l === 'quant') qOpen();   // opened straight on Quant
}
