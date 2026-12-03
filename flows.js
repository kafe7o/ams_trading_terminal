// AMS терминал - таб Orderflow: Coinbase premium и funding/отворени позиции от всички големи борси.
//  * Coinbase premium = цената на BTC в Coinbase (BTC/USD, където купуват американските институции) минус Binance (BTC/USDT спот), на секундата.
//    Положителна: в САЩ купуват по-силно от останалия свят. Отрицателна: в САЩ продават. История: 5-минутни свещи (24 ч) или часови (12 дни).
//  * Funding и отворени позиции: Binance, Bybit, OKX, Bitget, сборно и среднопретеглено по позициите. Обновява се на 5 секунди, докато табът се вижда.
// Всичко е безплатно и без ключ, браузърът пита борсите сам.
{
const root = document.querySelector('.layer[data-l="of"]');
if (root && document.getElementById('cbp')) {
  const $ = id => document.getElementById(id), T = s => window.T ? window.T(s) : s;
  const fmt = (v, d = 0) => Number(v).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d }), sg = (v, d) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v), d);
  const shown = () => (window.amsShown ? window.amsShown('of') : root.classList.contains('on')) && !document.hidden;
  const j = u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

  // ---------- Coinbase premium
  let cb = null, bn = null, cbAt = 0, bnAt = 0, wsC = null, wsB = null, span = 1, hist = null, histAt = 0, histSpan = 0;
  function openWs() {
    if (!wsC) { try { wsC = new WebSocket('wss://ws-feed.exchange.coinbase.com'); wsC.onopen = () => wsC.send(JSON.stringify({ type: 'subscribe', product_ids: ['BTC-USD'], channels: ['ticker'] }));
      wsC.onmessage = e => { try { const d = JSON.parse(e.data); if (d.type === 'ticker' && d.price) { cb = +d.price; cbAt = Date.now(); } } catch (x) {} };
      wsC.onclose = () => { wsC = null; }; } catch (e) { wsC = null; } }
    if (!wsB) { try { wsB = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@aggTrade'); wsB.onmessage = e => { try { const d = JSON.parse(e.data); bn = +d.p; bnAt = Date.now(); } catch (x) {} }; wsB.onclose = () => { wsB = null; }; } catch (e) { wsB = null; } }
  }
  const closeWs = () => { for (const w of [wsC, wsB]) if (w) { w.onclose = null; try { w.close(); } catch (e) {} } wsC = wsB = null; };
  async function loadHist() {   // premium в долари за всяка свещ: затварянето в Coinbase минус затварянето в Binance спот
    const g = span === 1 ? 300 : 3600, [c, b] = await Promise.all([j(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${g}`), j(`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${span === 1 ? '5m' : '1h'}&limit=300`)]);
    const B = new Map(b.map(x => [Math.floor(x[0] / 1000), +x[4]])); hist = c.map(x => [x[0] * 1000, B.get(x[0]) ? x[4] - B.get(x[0]) : null, B.get(x[0])]).filter(x => x[1] != null).sort((p, q) => p[0] - q[0]);
    if (span === 1) hist = hist.filter(x => x[0] > Date.now() - 864e5); histAt = Date.now(); histSpan = span;
  }
  function drawPrem() {
    const now = Date.now(), ok = cb && bn && now - cbAt < 30e3 && now - bnAt < 30e3, d = ok ? cb - bn : null, p = ok ? d / bn * 100 : null;
    $('cbpv').innerHTML = ok ? `<b class="${d >= 0 ? 'L' : 'S'}">${sg(d, 1)} $</b><span>${sg(p, 3)}%</span>` : `<b>–</b><span>${T('свързвам се с Coinbase и Binance…')}</span>`;
    $('cbpsay').textContent = !ok ? '' : Math.abs(p) < 0.02 ? 'Почти няма разлика: в САЩ и по света купуват и продават еднакво.' : d > 0 ? 'В Coinbase BTC е по-скъп: в САЩ (институции, ETF) купуват по-силно от останалия свят.' : 'В Coinbase BTC е по-евтин: в САЩ продават по-силно от останалия свят.';
    if (!hist || !hist.length) return; const H = hist, W = Math.max(200, $('cbp').clientWidth || 560), Hh = 130, pad = 4, mx = Math.max(1, ...H.map(x => Math.abs(x[1])), ok ? Math.abs(d) : 0), t0 = H[0][0], t1 = ok ? now : H[H.length - 1][0];
    const X = t => pad + (t - t0) / Math.max(1, t1 - t0) * (W - 2 * pad), Y = v => Hh / 2 - v / mx * (Hh / 2 - 8), pts = H.map(x => [X(x[0]), Y(x[1])]); if (ok) pts.push([X(now), Y(d)]);
    const line = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(''), area = line + `L${pts[pts.length - 1][0].toFixed(1)},${Hh / 2}L${pts[0][0].toFixed(1)},${Hh / 2}Z`;
    const avg = H.reduce((s, x) => s + x[1], 0) / H.length, pos = H.filter(x => x[1] > 0).length / H.length;
    $('cbpsvg').innerHTML = `<defs><clipPath id="cbup"><rect x="0" y="0" width="${W}" height="${Hh / 2}"/></clipPath><clipPath id="cbdn"><rect x="0" y="${Hh / 2}" width="${W}" height="${Hh / 2}"/></clipPath></defs>`
      + `<path d="${area}" fill="rgba(14,203,129,.25)" clip-path="url(#cbup)"/><path d="${area}" fill="rgba(246,70,93,.25)" clip-path="url(#cbdn)"/>`
      + `<line x1="0" x2="${W}" y1="${Hh / 2}" y2="${Hh / 2}" stroke="var(--line2)" stroke-dasharray="3 3"/><path d="${line}" fill="none" stroke="var(--ink)" stroke-width="1.2"/>`
      + `<text x="4" y="11" font-size="10" fill="var(--mute)">+${fmt(mx, 0)} $</text><text x="4" y="${Hh - 3}" font-size="10" fill="var(--mute)">−${fmt(mx, 0)} $</text>`;
    $('cbp').setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    $('cbpkv').innerHTML = `<div><span>${span === 1 ? 'Средно за 24 ч' : 'Средно за 12 дни'}</span><b class="${avg >= 0 ? 'L' : 'S'}">${sg(avg, 1)} $</b></div><div><span>Време над нулата</span><b>${Math.round(pos * 100)}%</b></div>`;
  }
  root.addEventListener('click', e => { const b = e.target.closest('[data-cbs]'); if (!b) return; span = +b.dataset.cbs; root.querySelectorAll('[data-cbs]').forEach(x => x.classList.toggle('on', x === b)); hist = null; loadHist().then(drawPrem).catch(() => {}); });

  // ---------- funding и отворени позиции по борси (funding е за 8 часа; годишно = ×3×365)
  const EX = [
    ['Binance', async () => { const [p, o] = await Promise.all([j('https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT'), j('https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT')]); return { f: +p.lastFundingRate, oi: +o.openInterest, px: +p.markPrice }; },
      async () => { const h = await j('https://fapi.binance.com/futures/data/openInterestHist?symbol=BTCUSDT&period=1h&limit=25'); return +h[0].sumOpenInterest; }],
    ['Bybit', async () => { const t = (await j('https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT')).result.list[0]; return { f: +t.fundingRate, oi: t.singleOpenInterest ? +t.singleOpenInterest : +t.openInterest / 2, px: +t.markPrice }; },   // Bybit: openInterest е сборът от двете страни, тук е едната, както при другите
      async () => { const h = (await j('https://api.bybit.com/v5/market/open-interest?category=linear&symbol=BTCUSDT&intervalTime=1h&limit=25')).result.list; const x = h[h.length - 1]; return +(x.singleOpenInterest || x.openInterest); }],
    ['OKX', async () => { const [f, o] = await Promise.all([j('https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP'), j('https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USDT-SWAP')]); return { f: +f.data[0].fundingRate, oi: +o.data[0].oiCcy, usd: +o.data[0].oiUsd }; }, null],
    ['Bitget', async () => { const [t, o] = await Promise.all([j('https://api.bitget.com/api/v2/mix/market/ticker?symbol=BTCUSDT&productType=USDT-FUTURES'), j('https://api.bitget.com/api/v2/mix/market/open-interest?symbol=BTCUSDT&productType=USDT-FUTURES')]); return { f: +t.data[0].fundingRate, oi: +o.data.openInterestList[0].size, px: +t.data[0].markPrice }; }, null]];
  const FR = new Map(), OI0 = new Map(); let frBusy = false, oiAt = 0;
  async function loadFunding() {
    if (frBusy) return; frBusy = true;
    await Promise.all(EX.map(async ([n, now, ago]) => { try { const x = await now(); FR.set(n, { ...x, at: Date.now() }); } catch (e) { const o = FR.get(n); if (!o || Date.now() - o.at > 60e3) FR.set(n, { err: true, at: Date.now() }); } }));
    if (Date.now() - oiAt > 300e3) { oiAt = Date.now(); await Promise.all(EX.map(async ([n, , ago]) => { if (ago) try { OI0.set(n, await ago()); } catch (e) {} })); }
    frBusy = false; drawFunding();
  }
  function drawFunding() {
    const px = window.ams && window.ams.mark || [...FR.values()].find(x => x.px)?.px || 0; let sOI = 0, sF = 0, rows = '';
    for (const [n] of EX) { const x = FR.get(n); if (!x || x.err) { rows += `<tr><td>${n}</td><td colspan="4" class="mute">${x ? T('не отговаря') : T('зареждане…')}</td></tr>`; continue; }
      const oi = x.oi, usd = x.usd || oi * (x.px || px), ch = OI0.has(n) ? (oi / OI0.get(n) - 1) * 100 : null, yr = x.f * 3 * 365 * 100;
      sOI += usd; sF += x.f * usd;
      rows += `<tr><td>${n}</td><td class="${x.f >= 0 ? 'L' : 'S'}">${sg(x.f * 100, 4)}%</td><td class="${yr >= 0 ? 'L' : 'S'}">${sg(yr, 1)}%</td><td>${fmt(oi, 0)} BTC<small>${fmt(usd / 1e9, 2)} млрд $</small></td><td class="${ch == null ? 'mute' : ch >= 0 ? 'L' : 'S'}">${ch == null ? '–' : sg(ch, 1) + '%'}</td></tr>`; }
    const fa = sOI ? sF / sOI : 0, ya = fa * 3 * 365 * 100;
    $('frtab').innerHTML = `<thead><tr><th>Борса</th><th>Funding 8 ч</th><th>Годишно</th><th>Отворени позиции</th><th>24 ч</th></tr></thead><tbody>${rows}</tbody>`
      + `<tfoot><tr><td>Общо</td><td class="${fa >= 0 ? 'L' : 'S'}">${sg(fa * 100, 4)}%</td><td class="${ya >= 0 ? 'L' : 'S'}">${sg(ya, 1)}%</td><td>${fmt(sOI / 1e9, 2)} млрд $</td><td></td></tr></tfoot>`;
    $('frsay').textContent = !sOI ? '' : ya > 30 ? 'Funding е висок: лонговете плащат много на шортовете. Пазарът е прегрят с лонгове, често преди изчистване надолу.'
      : ya < -10 ? 'Funding е отрицателен: шортовете плащат на лонговете. Много хора залагат на спад, често преди изчистване нагоре.'
      : 'Funding е нормален: нито лонговете, нито шортовете са прекалено натоварени.';
  }
  // ---------- работи само докато табът се вижда
  let tk = 0;
  setInterval(() => { if (!shown()) { closeWs(); return; } openWs(); drawPrem(); tk++;
    if (tk % 5 === 1) loadFunding();
    if (!hist || histSpan !== span || Date.now() - histAt > (span === 1 ? 300e3 : 1800e3)) { histAt = Date.now(); loadHist().then(drawPrem).catch(e => { $('cbpsay').textContent = 'Историята не се зареди: ' + (e.message || e); }); } }, 1000);
}
}
