// AMS терминал - таб „Пазари“: топлинна карта на крипто пазара, сравнение на активи от една начална точка
// и корелации. Криптото и златото (PAXG) идват от Binance, Nasdaq, S&P 500 и доларът от FRED през сървъра.
{
const root = document.querySelector('.layer[data-l="mkt"]');
if (root) {
  const $ = id => document.getElementById(id), local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const bn = p => fetch(local ? '/p/fapi' + p : 'https://fapi.binance.com' + p).then(r => { if (!r.ok) throw new Error('Binance ' + r.status); return r.json(); });
  const num = (v, d = 1) => v.toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d }), pct = v => (v >= 0 ? '+' : '−') + num(Math.abs(v)) + '%';
  const big = v => v >= 1e9 ? num(v / 1e9) + ' млрд $' : num(v / 1e6, 0) + ' млн $';

  // ---------- details window (a click on a tile, a country or an asset opens it): numbers on top, a chart with periods under them
  window.amsDetail = ({ title, sub, stats, load, unit, periods, extra }) => { const d = document.createElement('dialog'); d.className = 'ndlg ddlg'; const per = periods || [[30, '1М'], [90, '3М'], [365, '1Г']]; let days = per[Math.min(1, per.length - 1)][0], pts = null;
    d.innerHTML = `<div class="nd-h"><span class="imp" style="background:var(--acc)"></span><div><b></b><small></small></div><button type="button" class="nd-x" aria-label="Затвори">✕</button></div><div class="kv kv4 dstats"></div><div class="vtop dper"><span class="tfs" role="group" aria-label="Период">${per.map(([n, l]) => `<button type="button" class="tf${n === days ? ' on' : ''}" data-dd="${n}">${l}</button>`).join('')}</span><span class="vchg" id="dchg"></span></div><div class="vwrap"><svg role="img" aria-label="Графика"></svg><div class="vtip" hidden></div></div><div class="dextra"></div>`;
    d.querySelector('.nd-h b').textContent = title; d.querySelector('.nd-h small').textContent = sub || ''; d.querySelector('.dstats').innerHTML = stats || ''; d.querySelector('.dextra').innerHTML = extra || ''; document.body.appendChild(d);
    const svg = d.querySelector('svg'), draw = () => { if (!pts) return; const from = Date.now() - days * 864e5, p = pts.filter(x => x[0] >= from); if (p.length < 2) { svg.innerHTML = ''; d.querySelector('#dchg').textContent = 'няма достатъчно данни за периода'; return; }
      const ch = (p.at(-1)[1] / p[0][1] - 1) * 100, el = d.querySelector('#dchg'); el.textContent = `${pct(ch)} за периода`; el.className = 'vchg ' + (ch >= 0 ? 'L' : 'S'); window.amsLineChart(svg, [{ name: title, color: ch >= 0 ? '#0ecb81' : '#f6465d', fill: true, pts: p }], unit || ''); };
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.nd-x')) return d.close(); const b = e.target.closest('[data-dd]'); if (b) { days = +b.dataset.dd; d.querySelectorAll('[data-dd]').forEach(x => x.classList.toggle('on', x === b)); draw(); } });
    d.addEventListener('close', () => d.remove()); d.showModal(); d.querySelector('#dchg').textContent = 'зареждам графиката…';
    Promise.resolve().then(load).then(r => { pts = r; draw(); }).catch(e => { d.querySelector('#dchg').textContent = 'графиката не се зареди (' + (e.message || e) + ')'; }); };
  // a Binance contract: the day's numbers from the ticker, daily closes for the chart
  window.amsAsset = (sym, name, x) => window.amsDetail({ title: name, sub: sym + ' · Binance, безсрочен договор', unit: '',
    stats: x ? `<div><span>Цена</span><b>${(+x.lastPrice).toLocaleString('bg-BG', { maximumFractionDigits: 6 })}</b></div><div><span>За 24 часа</span><b class="${+x.priceChangePercent >= 0 ? 'L' : 'S'}">${pct(+x.priceChangePercent)}</b></div><div><span>Най-високо / най-ниско</span><b>${(+x.highPrice).toLocaleString('bg-BG', { maximumFractionDigits: 6 })} / ${(+x.lowPrice).toLocaleString('bg-BG', { maximumFractionDigits: 6 })}</b></div><div><span>Оборот за 24 часа</span><b>${big(+x.quoteVolume)}</b></div>` : '',
    load: async () => (await bn(`/fapi/v1/klines?symbol=${sym}&interval=1d&limit=400`)).map(r => [r[0], +r[4]]) });

  // ---------- heatmap: the 50 most traded USDT perpetuals, area by turnover, colour by the day's move
  let tiles = [];
  function squarify(items, x, y, w, h) {
    const out = []; let row = [];
    const worst = (r, side) => { const s = r.reduce((a, b) => a + b.v, 0), mx = Math.max(...r.map(q => q.v)), mn = Math.min(...r.map(q => q.v)); return Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); };
    const flush = () => { const s = row.reduce((a, b) => a + b.v, 0); if (!s) return;
      if (w >= h) { const rw = s / h; let yy = y; for (const r of row) { const rh = r.v / rw; out.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; } x += rw; w -= rw; }
      else { const rh = s / w; let xx = x; for (const r of row) { const rw = r.v / rh; out.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; } y += rh; h -= rh; } row = []; };
    for (const it of items) { const side = Math.min(w, h); if (row.length && worst(row.concat(it), side) > worst(row, side)) flush(); row.push(it); } flush(); return out;
  }
  const tone = c => { const t = Math.max(-1, Math.min(1, c / 8)), a = 0.16 + Math.abs(t) * 0.7; return t >= 0 ? `rgba(14,203,129,${a})` : `rgba(246,70,93,${a})`; };
  function drawHeat() {
    const el = $('heat'), W = el.clientWidth, H = el.clientHeight; if (!W || !H || !tiles.length) return;
    const sum = tiles.reduce((a, t) => a + t.wt, 0), items = tiles.map(t => ({ ...t, v: t.wt / sum * W * H }));
    el.innerHTML = squarify(items, 0, 0, W, H).map(t => { const s = Math.min(t.w, t.h), fs = Math.max(9, Math.min(26, s / 3.2)), show = t.w > 34 && t.h > 22;
      return `<div class="ht" data-s="${t.s}" style="left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px;width:${t.w.toFixed(1)}px;height:${t.h.toFixed(1)}px;background:${tone(t.c)};font-size:${fs.toFixed(1)}px" title="${t.n}: ${pct(t.c)} · цена ${t.p} · обем за 24 ч ${big(t.q)}">${show ? `<b>${t.n}</b>${t.h > 40 ? `<span>${pct(t.c)}</span>` : ''}` : ''}</div>`; }).join('');
  }
  async function loadHeat() {
    // only crypto: Binance also lists stocks, gold and oil as futures (NVDA, SPY, XAU, CL...), which do not belong in a crypto map or its average
    let coin = null; try { const L = window.ams && window.ams.symbols ? await window.ams.symbols() : null; if (L) coin = new Set(L.filter(x => x[3] === 'COIN').map(x => x[0])); } catch (e) {}
    try { const all = (window.amsTickers ? await window.amsTickers(bn) : await bn('/fapi/v1/ticker/24hr')), top = all.filter(x => /USDT$/.test(x.symbol) && !x.symbol.includes('_') && +x.quoteVolume > 0 && (!coin || coin.has(x.symbol))).sort((a, b) => b.quoteVolume - a.quoteVolume).slice(0, 50);
      tiles = top.map(x => ({ s: x.symbol, raw: x, n: x.symbol.replace(/USDT$/, '').replace(/^1000+/, ''), c: +x.priceChangePercent, q: +x.quoteVolume, p: (+x.lastPrice).toLocaleString('bg-BG', { maximumFractionDigits: 6 }), wt: Math.pow(+x.quoteVolume, 0.55) }));
      const up = tiles.filter(t => t.c > 0).length, med = [...tiles].sort((a, b) => a.c - b.c)[Math.floor(tiles.length / 2)].c, best = tiles.reduce((a, t) => t.c > a.c ? t : a), worst = tiles.reduce((a, t) => t.c < a.c ? t : a);
      $('heatsub').textContent = `топ ${tiles.length} по оборот · Binance фючърси · ${window.amsStreamLive && window.amsStreamLive() ? 'на живо' : 'на 30 сек'}`;
      $('heatkv').innerHTML = `<div><span>Растат</span><b class="${up * 2 >= tiles.length ? 'L' : 'S'}">${up} от ${tiles.length}</b></div><div><span>Средната монета</span><b class="${med >= 0 ? 'L' : 'S'}">${pct(med)}</b></div><div><span>Най-силна</span><b class="L">${best.n} ${pct(best.c)}</b></div><div><span>Най-слаба</span><b class="S">${worst.n} ${pct(worst.c)}</b></div>`;
      drawHeat(); } catch (e) { if (!tiles.length) $('heat').innerHTML = `<p class="err">Пазарът не се зареди (${e.message || e}). Опитвам пак.</p>`; }
  }

  // ---------- comparison and correlations: daily closes
  const A = [['BTC', 'BTCUSDT', '#ff7a17'], ['ETH', 'ETHUSDT', '#7c9cff'], ['SOL', 'SOLUSDT', '#0ecb81'], ['Злато', 'PAXGUSDT', '#ffd23f'], ['Nasdaq', 'fred:NASDAQCOM', '#4dd0e1'], ['S&P 500', 'fred:SP500', 'var(--body)'], ['Долар', 'fred:DTWEXBGS', '#f6465d']];
  const S = new Map(); let cmpDays = 90, corDays = 90; const off = new Set(['SOL', 'S&P 500']);
  const dayKey = t => Math.floor(t / 864e5);
  async function loadSeries() {
    await Promise.all(A.map(async ([n, src]) => { try {
      if (src.startsWith('fred:')) { const t = await fetch('/m/fred?id=' + src.slice(5), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('FRED'); return r.text(); });
        S.set(n, t.trim().split('\n').slice(1).map(l => { const [d, v] = l.split(','); return [Date.parse(d), v == null || v.trim() === '' || v.trim() === '.' ? NaN : +v]; }).filter(x => isFinite(x[0]) && isFinite(x[1])).slice(-420)); }
      else S.set(n, (await bn(`/fapi/v1/klines?symbol=${src}&interval=1d&limit=400`)).map(r => [r[0], +r[4]]));
    } catch (e) { /* that asset is left out of the chart and the table */ } }));
    drawCmp(); drawCor();
  }
  function drawCmp() {
    const svg = $('cmpsvg'); if (!window.amsLineChart || !S.size) return; const from = Date.now() - cmpDays * 864e5, ser = [], leg = [];
    for (const [n, , col] of A) { const p = (S.get(n) || []).filter(x => x[0] >= from); if (p.length < 2) continue; const ch = (p.at(-1)[1] / p[0][1] - 1) * 100;
      leg.push(`<button type="button" class="cl${off.has(n) ? ' off' : ''}" data-cl="${n}"><i style="background:${col}"></i>${n} <b class="${ch >= 0 ? 'L' : 'S'}">${pct(ch)}</b></button>`);
      if (!off.has(n)) ser.push({ name: n, color: col, pts: p.map(x => [x[0], (x[1] / p[0][1] - 1) * 100]) }); }
    $('cmpleg').innerHTML = leg.join(''); if (ser.length) window.amsLineChart(svg, ser, '%'); else svg.innerHTML = '';
  }
  function corr(a, b, days) {   // daily returns on the days both markets have a close (stock markets rest at weekends)
    const mb = new Map(b.map(x => [dayKey(x[0]), x[1]])), from = dayKey(Date.now()) - days, common = a.filter(x => dayKey(x[0]) >= from && mb.has(dayKey(x[0]))).map(x => [x[1], mb.get(dayKey(x[0]))]);
    if (common.length < 12) return null; const ra = [], rb = []; for (let i = 1; i < common.length; i++) { ra.push(Math.log(common[i][0] / common[i - 1][0])); rb.push(Math.log(common[i][1] / common[i - 1][1])); }
    const m = v => v.reduce((s, x) => s + x, 0) / v.length, ma = m(ra), mbb = m(rb); let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < ra.length; i++) { sab += (ra[i] - ma) * (rb[i] - mbb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mbb) ** 2; }
    return saa && sbb ? sab / Math.sqrt(saa * sbb) : null;
  }
  function drawCor() {
    const names = A.map(a => a[0]).filter(n => (S.get(n) || []).length > 20); if (names.length < 2) return;
    const cell = r => r == null ? '<td class="na">–</td>' : `<td style="background:${r >= 0 ? `rgba(14,203,129,${Math.abs(r) * 0.6})` : `rgba(246,70,93,${Math.abs(r) * 0.6})`}">${(r >= 0 ? '+' : '−') + num(Math.abs(r), 2)}</td>`;
    $('cortab').innerHTML = `<table class="cor"><thead><tr><th></th>${names.map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${names.map(a => `<tr><th>${a}</th>${names.map(b => a === b ? '<td class="self">1</td>' : cell(corr(S.get(a), S.get(b), corDays))).join('')}</tr>`).join('')}</tbody></table>`;
    const withBtc = names.filter(n => n !== 'BTC').map(n => [n, corr(S.get('BTC'), S.get(n), corDays)]).filter(x => x[1] != null).sort((x, y) => y[1] - x[1]);
    if (withBtc.length) { const hi = withBtc[0], lo = withBtc.at(-1); $('corsay').innerHTML = `За последните ${corDays} дни BTC върви най-плътно с <b>${hi[0]}</b> (${num(hi[1], 2)}) и най-слабо с <b>${lo[0]}</b> (${num(lo[1], 2)}).`; }
  }
  document.addEventListener('click', e => { const t = e.target.closest('.ht[data-s]'); if (!t || e.target.closest('.ddlg')) return; const x = tiles.find(q => q.s === t.dataset.s); if (x) window.amsAsset(x.s, x.n, x.raw); });
  root.addEventListener('click', e => { const b = e.target.closest('[data-cd],[data-rd],[data-cl]'); if (!b) return;
    if (b.dataset.cl) { off.has(b.dataset.cl) ? off.delete(b.dataset.cl) : off.add(b.dataset.cl); drawCmp(); return; }
    if (b.dataset.cd) { cmpDays = +b.dataset.cd; root.querySelectorAll('[data-cd]').forEach(x => x.classList.toggle('on', x === b)); drawCmp(); } else { corDays = +b.dataset.rd; root.querySelectorAll('[data-rd]').forEach(x => x.classList.toggle('on', x === b)); drawCor(); } });
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { drawHeat(); drawCmp(); }, 120); }).observe($('heat'));
  // loaded when the tab is first opened, then kept fresh while it is on screen
  let started = false; const shown = () => window.amsShown ? window.amsShown('mkt') : root.classList.contains('on'), tick = () => { if (!shown() || document.hidden) return; if (!started) { started = true; loadSeries(); setInterval(() => { if (shown()) loadSeries(); }, 3600e3); } loadHeat(); };
  new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); addEventListener('ams-view', tick); setInterval(tick, 30e3); tick();
  let down = false; root.addEventListener('pointerdown', () => { down = true; }); addEventListener('pointerup', () => setTimeout(() => { down = false; }, 80));   // every second while the live stream runs; not in the middle of a click
  setInterval(() => { if (!down && started && window.amsStreamLive && window.amsStreamLive() && shown() && !document.hidden) loadHeat(); }, 1000);
}
}
