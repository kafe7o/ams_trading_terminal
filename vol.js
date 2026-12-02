// AMS терминал - таб „Волатилност“: индексът DVOL на Deribit, къде е спрямо последната година (IV ранг),
// очаквана срещу реална волатилност и пут/кол по падежи. DVOL идва през сървъра (/p/drb), свещите от Binance.
{
const root = document.querySelector('.layer[data-l="vol"]');
if (root) {
  const $ = id => document.getElementById(id), num = (v, d = 1) => v.toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
  const local = ['localhost', '127.0.0.1'].includes(location.hostname), get = (h, p) => fetch(h === 'fapi' && !local ? 'https://fapi.binance.com' + p : `/p/${h}${p}`).then(r => { if (!r.ok) throw new Error(h + ' ' + r.status); return r.json(); });
  const MON = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'], day = t => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
  let DV = [], RV = [], range = 365, PC = null;
  // a line chart drawn to the width it has, with a crosshair that reads the values under the pointer
  function chart(svg, series, unit) {
    svg._d = [series, unit]; const W = svg.clientWidth, H = svg.closest('.xdlg') ? Math.max(320, Math.round(innerHeight * 0.92 - 300)) : svg.closest('.ddlg') ? 300 : 230;   /* taller when the card is opened big */ if (!W) return; const all = series.flatMap(s => s.pts); if (all.length < 2) { svg.innerHTML = ''; return; }
    const L = 6, R = 46, T = 10, B = 22, t0 = Math.min(...all.map(p => p[0])), t1 = Math.max(...all.map(p => p[0]));
    let lo = Math.min(...all.map(p => p[1])), hi = Math.max(...all.map(p => p[1])); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = t => L + (t - t0) / (t1 - t0 || 1) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    let o = ''; for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Y(v); o += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.06)"/><text x="${W - R + 6}" y="${y + 3.5}" class="vx">${num(v, unit === '×' ? 2 : 0)}${unit}</text>`; }
    const d0 = new Date(t0); let m = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 1), every = Math.max(1, Math.ceil((t1 - t0) / 864e5 / 30 / Math.max(2, Math.floor((W - R) / 70))));
    for (let i = 0; m < t1; i++, m = Date.UTC(new Date(m).getUTCFullYear(), new Date(m).getUTCMonth() + 1, 1)) if (i % every === 0) o += `<text x="${X(m)}" y="${H - 6}" class="vx" text-anchor="middle">${MON[new Date(m).getUTCMonth()]}</text>`;
    if (t1 - t0 < 45 * 864e5) for (let t = Math.ceil(t0 / 864e5 / 7) * 7 * 864e5; t < t1; t += 7 * 864e5) o += `<text x="${X(t)}" y="${H - 6}" class="vx" text-anchor="middle">${day(t)}</text>`;
    series.forEach((s, i) => { const path = s.pts.map((p, j) => (j ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
      if (s.fill) o += `<path d="${path}L${X(s.pts.at(-1)[0])} ${H - B}L${X(s.pts[0][0])} ${H - B}Z" fill="${s.color}" opacity=".1"/>`;
      o += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${i ? 1.4 : 1.8}" stroke-linejoin="round"/>`; });
    o += `<g class="vh" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 3"/>${series.map(s => `<circle r="3.5" fill="${s.color}" stroke="#0a0a0a" stroke-width="1.5"/>`).join('')}</g><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = o;
    const g = svg.querySelector('.vh'), tip = svg.parentNode.querySelector('.vtip'), base = series[0].pts;
    svg.onpointermove = e => { const r = svg.getBoundingClientRect(), t = t0 + (e.clientX - r.left - L) / (W - L - R) * (t1 - t0); let b = 0; for (let i = 1; i < base.length; i++) if (Math.abs(base[i][0] - t) < Math.abs(base[b][0] - t)) b = i;
      const x = X(base[b][0]); g.setAttribute('visibility', 'visible'); g.querySelector('line').setAttribute('x1', x); g.querySelector('line').setAttribute('x2', x); const rows = [];
      series.forEach((s, i) => { const p = s.pts.reduce((a, q) => Math.abs(q[0] - base[b][0]) < Math.abs(a[0] - base[b][0]) ? q : a); const c = g.querySelectorAll('circle')[i]; c.setAttribute('cx', X(p[0])); c.setAttribute('cy', Y(p[1])); rows.push(`<div><i style="background:${s.color}"></i>${s.name} <b>${num(p[1], unit === '×' ? 2 : 1)}${unit}</b></div>`); });
      if (tip) { tip.hidden = false; tip.innerHTML = `<span>${day(base[b][0])} ${new Date(base[b][0]).getUTCFullYear()}</span>${rows.join('')}`; tip.style.left = Math.min(W - 170, Math.max(4, x + 10)) + 'px'; } };
    svg.onpointerleave = () => { g.setAttribute('visibility', 'hidden'); if (tip) tip.hidden = true; };
  }
  addEventListener('resize', () => { for (const g of document.querySelectorAll('.vwrap svg')) if (g._d && g.clientWidth) chart(g, g._d[0], g._d[1]); });
  window.amsLineChart = chart;   // the Markets tab draws its comparison with the same chart
  function render() {
    if (!DV.length) return; const now = DV.at(-1), cur = now[1], t24 = now[0] - 864e5, prev = DV.reduce((a, p) => Math.abs(p[0] - t24) < Math.abs(a[0] - t24) ? p : a)[1], yr = DV.filter(p => p[0] >= now[0] - 365 * 864e5);
    $('dvnow').textContent = num(cur); const ch = cur - prev, el = $('dvchg'); el.textContent = `${ch >= 0 ? '+' : '−'}${num(Math.abs(ch))} за 24 часа`; el.className = 'vchg ' + (Math.abs(ch) < 0.05 ? '' : ch > 0 ? 'S' : 'L');
    $('dvmove').innerHTML = `Опциите залагат на около <b>±${num(cur / Math.sqrt(365))}%</b> движение на ден и <b>±${num(cur / Math.sqrt(52))}%</b> на седмица.`;
    chart($('dvsvg'), [{ name: 'DVOL', color: '#b388ff', fill: true, pts: DV.filter(p => p[0] >= now[0] - range * 864e5) }], '');
    // IV rank: where today's value sits between the year's low and high; percentile: the share of days that were lower
    const lo = yr.reduce((a, p) => p[1] < a[1] ? p : a), hi = yr.reduce((a, p) => p[1] > a[1] ? p : a), rank = (cur - lo[1]) / (hi[1] - lo[1] || 1) * 100, pct = yr.filter(p => p[1] < cur).length / yr.length * 100;
    const word = rank < 25 ? ['евтини', 'L'] : rank > 75 ? ['скъпи', 'S'] : ['в средата', ''];
    $('ivrank').innerHTML = `<div class="vbig"><b>${num(rank, 0)}</b><span>IV ранг от 100</span></div><div class="vbar"><i style="left:${Math.max(0, Math.min(100, rank))}%"></i></div>
      <div class="vends"><span>най-ниско <b>${num(lo[1])}</b> · ${day(lo[0])}</span><span>най-високо <b>${num(hi[1])}</b> · ${day(hi[0])}</span></div>
      <div class="kv"><div><span>Перцентил</span><b>${num(pct, 0)}%</b></div><div><span>Какво значи</span><b class="${word[1]}">опциите са ${word[0]}</b></div></div>
      <p class="note">Ранг 0 е най-ниската волатилност за последните ${Math.round((now[0] - yr[0][0]) / 864e5)} дни, 100 е най-високата. Перцентилът казва в колко от дните волатилността е била под днешната.</p>`;
    if (RV.length) { const rv = RV.at(-1)[1], ratio = cur / rv, from = now[0] - 180 * 864e5, a = DV.filter(p => p[0] >= from), b = RV.filter(p => p[0] >= from);
      $('ivrvnow').textContent = num(ratio, 2) + '×'; $('ivrvsub').textContent = `очаквана ${num(cur)} · реална за 30 дни ${num(rv)}`;
      $('ivrvsay').textContent = ratio > 1.15 ? 'Опциите залагат на повече движение, отколкото пазарът реално прави.' : ratio < 0.9 ? 'Пазарът се движи повече, отколкото опциите са очаквали.' : 'Очакваното и реалното движение са близки.';
      chart($('ivrvsvg'), [{ name: 'очаквана', color: '#b388ff', pts: a }, { name: 'реална', color: '#ff7a17', pts: b }], ''); }
  }
  function renderPC() {
    const el = $('pcx'); if (!PC || !PC.length) return; const tc = PC.reduce((s, r) => s + r.c, 0), tp = PC.reduce((s, r) => s + r.p, 0), mx = Math.max(...PC.map(r => r.c + r.p)) || 1;
    el.innerHTML = `<div class="kv"><div><span>Пут/кол, всички падежи</span><b>${num(tp / (tc || 1), 2)}</b></div><div><span>Отворени опции</span><b>${num(tc + tp, 0)} BTC</b></div></div>` +
      PC.map(r => `<div class="pcr"><span>${r.e.slice(4, 6)}.${r.e.slice(2, 4)}</span><div class="pcb" style="width:${Math.max(6, (r.c + r.p) / mx * 100)}%" title="путове ${num(r.p, 0)} BTC · колове ${num(r.c, 0)} BTC"><i style="width:${r.p / (r.c + r.p || 1) * 100}%"></i></div><b>${num(r.p / (r.c || 1), 2)}</b></div>`).join('') +
      '<p class="note">Червеното са путовете, зеленото коловете, дължината е колко опции има в този падеж. Над 1 значи повече путове: търси се защита от спад.</p>';
  }
  async function load() {
    try { const end = Math.ceil(Date.now() / 3600e3) * 3600e3, j = await get('drb', `/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${end - 372 * 864e5}&end_timestamp=${end}&resolution=43200`);
      DV = j.result.data.map(r => [r[0], r[4]]).sort((a, b) => a[0] - b[0]);
      $('volerr').hidden = true; } catch (e) { const er = $('volerr'); er.hidden = false; er.textContent = 'Индексът на волатилността не се зареди (' + (e.message || e) + '). Опитвам пак след 5 минути.'; }
    try { const k = await get('fapi', '/fapi/v1/klines?symbol=BTCUSDT&interval=1d&limit=420'), c = k.map(r => [r[0], +r[4]]); RV = [];   // realized: 30 daily log returns, per year
      for (let i = 30; i < c.length; i++) { let s = 0; for (let j = i - 29; j <= i; j++) s += Math.log(c[j][1] / c[j - 1][1]) ** 2; RV.push([c[i][0], Math.sqrt(s / 30 * 365) * 100]); } } catch (e) { /* the ratio card stays empty */ }
    render();
  }
  root.addEventListener('click', e => { const b = e.target.closest('[data-vr]'); if (!b) return; range = +b.dataset.vr; root.querySelectorAll('[data-vr]').forEach(x => x.classList.toggle('on', x === b)); render(); });
  addEventListener('ams-opt', e => { PC = e.detail; renderPC(); });
  let rt; const redraw = () => { clearTimeout(rt); rt = setTimeout(render, 120); }; new ResizeObserver(redraw).observe($('dvsvg'));
  load(); setInterval(load, 5 * 60e3);
}
}
