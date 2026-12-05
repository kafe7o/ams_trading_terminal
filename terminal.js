// AMS терминал: графиката, решението на AMS BOT 2 и пазарните данни "за" и "против" в реално време.
{
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
// ---------- currency pairs (EUR/USD, USD/JPY…): Binance futures has none, so they come from Kraken's spot FX market, in the shape the rest of the terminal expects from Binance ----------
const FXP = new Map();   // switched off: the pairs came from Kraken, which is a crypto exchange and not the real currency market; the adapter below stays unused until there is a proper free source by the second
const KIV = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 }, KBASE = { '3m': '1m', '2h': '1h', '6h': '1h', '8h': '4h', '12h': '4h', '3d': '1d', '1w': '1d', '1M': '1d' };   // Kraken's own intervals; the others are built from a smaller one
const KMS = { '1m': 60e3, '3m': 180e3, '5m': 300e3, '15m': 900e3, '30m': 1800e3, '1h': 3600e3, '2h': 7200e3, '4h': 144e5, '6h': 216e5, '8h': 288e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5 };
const krk = async path => { const r = await fetch('https://api.kraken.com/0/public/' + path); if (!r.ok) throw new Error('Kraken ' + r.status); const j = await r.json(); if (j.error && j.error.length) throw new Error('Kraken ' + j.error[0]); return j.result; };
const fxOpen = (t, tf) => tf === '1M' ? Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), 1) : tf === '1w' ? Math.floor((t - 4 * 864e5) / 6048e5) * 6048e5 + 4 * 864e5 : Math.floor(t / KMS[tf]) * KMS[tf];   // weeks start on Monday, as on Binance
const fxEnd = (t, tf) => tf === '1M' ? Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1) - 1 : tf === '1w' ? t + 6048e5 - 1 : t + KMS[tf] - 1;
let fxKc = null;
async function fxKlines(sym, tf) {
  if (fxKc && fxKc.k === sym + tf && Date.now() - fxKc.at < 1500) return fxKc.p;
  const base = KIV[tf] ? tf : KBASE[tf], pr = krk(`OHLC?pair=${sym}&interval=${KIV[base]}`).then(res => { const a = res[Object.keys(res).find(k => k !== 'last')].map(x => [x[0] * 1000, +x[1], +x[2], +x[3], +x[4], +x[6]]), out = [];
    for (const x of a) { const t = base === tf ? x[0] : fxOpen(x[0], tf), l = out[out.length - 1]; if (l && l[0] === t) { l[2] = Math.max(l[2], x[2]); l[3] = Math.min(l[3], x[3]); l[4] = x[4]; l[5] += x[5]; } else out.push([t, x[1], x[2], x[3], x[4], x[5], fxEnd(t, tf)]); }
    if (base !== tf && out.length > 1 && a[0][0] !== out[0][0]) out.shift();   // the first built candle may be missing its beginning
    return out; });
  fxKc = { k: sym + tf, at: Date.now(), p: pr }; return pr;
}
let fxTc = null;
const fxTick = () => fxTc && Date.now() - fxTc.at < 3000 ? fxTc.p : (fxTc = { at: Date.now(), p: krk('Ticker?pair=' + [...FXP.keys()].join(',')).then(res => { const names = Object.keys(res), out = new Map(); for (const [s, [ws]] of FXP) { const [b, q] = ws.split('/'), k = names.find(n => n === s || n === 'Z' + b + 'Z' + q || n === b + q || n === ws); if (k) out.set(s, res[k]); }
  const usd = c => c === 'USD' ? 1 : out.has(c + 'USD') ? +out.get(c + 'USD').c[0] : out.has('USD' + c) ? 1 / +out.get('USD' + c).c[0] : 0, T = new Map();
  for (const [s, v] of out) { const b = FXP.get(s)[0].split('/')[0], last = +v.c[0], o = +v.o; T.set(s, { symbol: s, lastPrice: String(last), openPrice: String(o), priceChangePercent: (o ? (last / o - 1) * 100 : 0).toFixed(3), volume: v.v[1], quoteVolume: String(+v.v[1] * usd(b)) }); }   // turnover in dollars: the base currency's 24h volume at its dollar rate
  return T; }).catch(e => { fxTc = null; throw e; }) }).p;
async function fxApi(p, sym) {
  const q = new URLSearchParams(p.split('?')[1] || '');
  if (p.includes('/klines')) { let a = await fxKlines(sym, q.get('interval')); if (q.get('endTime')) a = a.filter(x => x[0] <= +q.get('endTime')); if (q.get('startTime')) a = a.filter(x => x[0] >= +q.get('startTime')); return q.get('startTime') ? a.slice(0, +q.get('limit') || 500) : a.slice(-(+q.get('limit') || 500)); }
  if (p.includes('/premiumIndex')) { const t = (await fxTick()).get(sym); if (!t) throw new Error('Kraken: няма ' + sym); return { markPrice: t.lastPrice, lastFundingRate: null, nextFundingTime: 0 }; }
  if (p.includes('/ticker/24hr')) { const t = (await fxTick()).get(sym); if (!t) throw new Error('Kraken: няма ' + sym); const h = await fxKlines(sym, '1h'), ago = h[h.length - 25];   // 24 hours back, like Binance's number
    return { ...t, priceChangePercent: ago ? ((+t.lastPrice / ago[4] - 1) * 100).toFixed(3) : t.priceChangePercent }; }
  throw new Error('няма такива данни за валутна двойка');
}
const fxHit = (h, p) => { if (h !== 'fapi') return null; const m = /[?&]symbol=([A-Z0-9]+)/.exec(p); return m && FXP.has(m[1]) ? m[1] : null; };
const api0 = (h, p) => fetch(local ? `/p/${h}${p}` : h === 'eapi' && window.AMS_CLOUD ? `${window.AMS_CLOUD}/p/eapi${p}` : `https://${h}.binance.com${p}`) /* options: Binance gives them to a server, not to a page */.then(r => { if (!r.ok) throw new Error(h + ' ' + r.status); return r.json(); });
// ---------- options of BTC and ETH come from Deribit, the real market (~93% of the open options; Binance has ~7%), in the shape Binance gives them,
// so the Options tab, the walls, max pain, GEX, the IV surface and the probabilities in Quant work unchanged. The other coins (BNB, SOL…) stay on Binance.
const DERU = new Map([['BTCUSDT', 'BTC'], ['ETHUSDT', 'ETH']]), DERC = new Map(), MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const nd = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), Nd = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), y = 1 - nd(x) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? y : 1 - y; };
function derSum(A) {   // every option of one coin on Deribit, cached 30 s; Deribit allows pages to read it
  const c = DERC.get(A); if (c && Date.now() - c.at < 30e3) return c.p;
  const p = fetch(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${A}&kind=option`).then(r => { if (!r.ok) throw new Error('Deribit ' + r.status); return r.json(); }).then(j => {
    const now = Date.now(), out = [];
    for (const x of j.result || []) { const m = /^([A-Z]+)-(\d{1,2})([A-Z]{3})(\d{2})-([\d.]+)-([CP])$/.exec(x.instrument_name); if (!m || !MON[m[3]]) continue;
      const exp = Date.UTC(2000 + +m[4], MON[m[3]] - 1, +m[2], 8), e = m[4] + String(MON[m[3]]).padStart(2, '0') + m[2].padStart(2, '0'), K = +m[5], F = +x.underlying_price, iv = +x.mark_iv / 100, T = (exp - now) / 31536e6;
      let delta = null, gamma = null, vega = null; if (F > 0 && iv > 0 && T > 0) { const sd = iv * Math.sqrt(T), d1 = (Math.log(F / K) + sd * sd / 2) / sd; delta = m[6] === 'C' ? Nd(d1) : Nd(d1) - 1; gamma = nd(d1) / (F * sd); vega = F * nd(d1) * Math.sqrt(T) / 100; }
      out.push({ symbol: `${A}-${e}-${m[5]}-${m[6]}`, e, exp, K, t: m[6], oi: +x.open_interest || 0, markPrice: String((+x.mark_price || 0) * F), markIV: String(iv), delta: String(delta), gamma: String(gamma), vega: String(vega) }); }
    if (!out.length) throw new Error('Deribit не върна опции за ' + A); return out; }).catch(e => { DERC.delete(A); throw e; });
  DERC.set(A, { at: Date.now(), p }); return p;
}
async function eapi(p) {
  if (p.startsWith('/eapi/v1/exchangeInfo')) { const [b, ...d] = await Promise.allSettled([api0('eapi', p), ...[...DERU.values()].map(derSum)]); const syms = [];
    if (b.status === 'fulfilled') for (const s of b.value.optionSymbols || []) if (!DERU.has(s.underlying)) syms.push(s);
    [...DERU.keys()].forEach((u, i) => { if (d[i].status === 'fulfilled') for (const o of d[i].value) syms.push({ symbol: o.symbol, underlying: u, strikePrice: String(o.K), side: o.t === 'C' ? 'CALL' : 'PUT', expiryDate: o.exp, src: 'deribit' }); });
    if (!syms.length) throw (b.reason || d[0].reason || new Error('няма опции')); return { optionSymbols: syms }; }
  let m = /^\/eapi\/v1\/mark\?underlying=([A-Z]+)$/.exec(p); if (m && DERU.has(m[1])) return (await derSum(DERU.get(m[1]))).map(({ symbol, markPrice, markIV, delta, gamma, vega }) => ({ symbol, markPrice, markIV, delta, gamma, vega }));
  m = /^\/eapi\/v1\/openInterest\?underlyingAsset=([A-Z]+)&expiration=(\d{6})$/.exec(p); if (m && [...DERU.values()].includes(m[1])) return (await derSum(m[1])).filter(o => o.e === m[2]).map(o => ({ symbol: o.symbol, sumOpenInterest: String(o.oi) }));
  return api0('eapi', p);
}
const optSrc = und => DERU.has(und) ? 'Deribit' : 'Binance';
const api = (h, p) => { if (h === 'eapi') return eapi(p); const fx = fxHit(h, p); return fx ? fxApi(p, fx) : api0(h, p); };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n, d = 0) => n == null || !isFinite(n) ? '–' : Number(n).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (n, d = 2) => n == null || !isFinite(n) ? '–' : (n > 0 ? '+' : '') + fmt(n, d) + '%';
const bg = t => new Date(t).toLocaleString('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const SIDE = { long: 'ЛОНГ', short: 'ШОРТ' };
const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));

// ---------- the chosen contract: BTCUSDT.P by default, any Binance futures contract from the symbol window ----------
let SYM = (() => { try { const v = localStorage.getItem('ams_sym'); return /^[A-Z0-9]{3,24}$/.test(v || '') && !/^(EUR|GBP|AUD|USD)(USD|GBP|CHF|CAD|JPY|AUD)$/.test(v) ? v : 'BTCUSDT'; } catch (e) { return 'BTCUSDT'; } })();
let PREF = {}; const readPref = () => { try { PREF = JSON.parse(localStorage.getItem('ams_ui') || '{}') || {}; } catch (e) { PREF = {}; } }; readPref();   // Settings → Графика
const isFx = s => FXP.has(s || SYM);   // a currency pair from Kraken: spot, so no funding, no open interest, no futures order flow
// how a contract is called on screen: a coin keeps the TradingView name of its perpetual (BTCUSDT.P); a stock, a fund or a commodity is called by its own ticker (NVDA, XAU), because "NVDAUSDT.P" reads like a mistake
const symRow = s => SLIST && SLIST.find(x => x[0] === (s || SYM));
const symName = s => { if (isFx(s)) return FXP.get(s || SYM)[0]; const r = symRow(s); return r && !/^(COIN|INDEX)$/.test(r[3]) ? r[1] : (s || SYM) + '.P'; };
const symSrc = () => { if (isFx()) return 'валута · Kraken'; const r = symRow(), k = r ? r[3] : 'COIN'; return (/EQUITY/.test(k) ? 'акция · договор в ' : k === 'COMMODITY' ? 'стока · договор в ' : k === 'PREMARKET' ? 'pre-IPO · договор в ' : k === 'FX' ? 'валута · договор в ' : '') + 'Binance'; };
const isBTC = () => SYM === 'BTCUSDT';                       // the bot, the options and the recorder are for this contract only
const btcFam = () => /^BTC(USDT|USDC|USD1?)$/.test(SYM);     // AMS (your strategy) shows only on bitcoin
const amsOn = () => !!OV.ams && btcFam();
let SLIST = (() => { try { const c = JSON.parse(localStorage.getItem('ams_syms') || 'null'); return c && Date.now() - c.at < 864e5 && Array.isArray(c.list) && !c.list.some(x => x[3] === 'FXK') ? c.list : null; } catch (e) { return null; } })(), slistP = null;
// every tradable perpetual: [symbol, base, quote, kind, decimals of the price]; read once a day, it is a big file
const symbols = () => SLIST ? Promise.resolve(SLIST) : slistP || (slistP = Promise.all([api('fapi', '/fapi/v1/exchangeInfo'), FXP.size ? fxTick().catch(() => null) : Promise.resolve(new Map())]).then(([j, fx]) => {
  SLIST = j.symbols.filter(s => s.status === 'TRADING' && /PERPETUAL$/.test(s.contractType)).map(s => { const tk = String((s.filters.find(f => f.filterType === 'PRICE_FILTER') || {}).tickSize || '0.01').replace(/0+$/, ''), d = (tk.split('.')[1] || '').length; return [s.symbol, s.baseAsset, s.quoteAsset, s.underlyingType || 'COIN', d]; }).concat([...FXP].filter(([k]) => fx && fx.has(k) && +fx.get(k).quoteVolume >= 250e3).map(([k, [ws, d]]) => [k, ws.split('/')[0], ws.split('/')[1], 'FXK', d]));   // only the pairs that really trade there: a pair with a few hundred dollars a day would show a stale price
  try { if (fx) localStorage.setItem('ams_syms', JSON.stringify({ at: Date.now(), list: SLIST })); } catch (e) {} return SLIST; }).finally(() => { slistP = null; }));
const sdec = () => { if (isBTC()) return PREF.dec === false ? 0 : 1; if (isFx()) return FXP.get(SYM)[1]; const s = SLIST && SLIST.find(x => x[0] === SYM); return s ? s[4] : 2; };   // how many decimals the price of this contract has
const pf = v => fmt(v, sdec());
const money = v => v >= 1e9 ? fmt(v / 1e9, 2) + ' млрд $' : v >= 1e6 ? fmt(v / 1e6, 1) + ' млн $' : fmt(v / 1e3) + ' хил $';
async function klinesN(sym, interval, n) {
  let out = [], end = Date.now();
  while (out.length < n) {
    const a = await api('fapi', `/fapi/v1/klines?symbol=${sym}&interval=${interval}&limit=1500&endTime=${end}`);
    if (!a.length) break;
    out = a.map(x => ({ t: x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], closeT: x[6] })).concat(out); end = a[0][0] - 1;
  }
  return out.filter(x => x.closeT < Date.now()).slice(-n);
}

// ---------- chart ----------
const LW = LightweightCharts;
const chart = LW.createChart($('chart'), { autoSize: true,
  layout: { background: { color: 'transparent' }, textColor: amsC('mute'), fontFamily: 'JetBrains Mono, Consolas, monospace', fontSize: 11, panes: { separatorColor: amsC('line') } },
  grid: { vertLines: { color: amsA('w', .045) }, horzLines: { color: amsA('w', .045) } },
  crosshair: { mode: 0,   /* free, like TradingView: the line stands where the mouse is, it does not jump to the candle's close */
    vertLine: { color: amsA('acc', .45), labelBackgroundColor: amsC('acc') }, horzLine: { color: amsA('acc', .45), labelBackgroundColor: amsC('acc') } },
  timeScale: { timeVisible: true, borderColor: amsC('line') }, rightPriceScale: { borderColor: amsC('line') }, localization: { timeFormatter: t => bg(t * 1000) } });
const candles = chart.addSeries(LW.CandlestickSeries, { upColor: '#089981', downColor: '#F23645', borderVisible: false, wickUpColor: '#089981', wickDownColor: '#F23645' });   // TradingView candle colours
const mkLine = (color, pane, w, style) => chart.addSeries(LW.LineSeries, { color, lineWidth: w || 1, lineStyle: style || 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
const e24 = mkLine(amsC('acc'), 0, 1), e39 = mkLine(amsC('mute'), 0, 1, 2), kS = mkLine('#FF5252', 1, 1), dS = mkLine('#2196F3', 1, 1);   // Pine v4 color.red / color.blue
// the WINDOW pane keeps the height it was dragged to (ams_winh); 260 px until then
const winH = () => { let v = 0; try { v = +localStorage.getItem('ams_winh'); } catch (e) {} const tot = chart.panes().reduce((s, p) => s + p.getHeight(), 0) || 800; return Math.round(Math.min(v >= 60 ? v : 260, Math.max(90, tot * 0.6))); }; window.amsWinH = winH;
const kLv = [80, 77, 25, 20].map(lv => kS.createPriceLine({ price: lv, color: amsA('mute', .7), lineStyle: 2, lineWidth: 1, axisLabelVisible: false }));
chart.panes()[1].setHeight(winH());
const setPriceFmt = () => { const d = sdec(); for (const s of [candles, e24, e39]) s.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: +Math.pow(10, -d).toFixed(d) } }); }; setPriceFmt();   // prices as on TradingView: 59000.1, and as many decimals as the contract has
// WINDOW pane always 0-100 like TradingView, thin lines; it cannot drift into a zoomed-in mess
for (const s of [kS, dS]) s.applyOptions({ lineWidth: 1, lastValueVisible: true, priceFormat: { type: 'price', precision: 1, minMove: 0.1 }, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) });
const lockOsc = () => kS.priceScale().applyOptions({ autoScale: true, scaleMargins: { top: 0.06, bottom: 0.06 } }); lockOsc();
$('chart').addEventListener('dblclick', lockOsc);
// ---------- HUD legend inside the chart, like TradingView: values of the candle under the cursor (or the last one) ----------
let hudI = null;
function hud(i) {
  const X = typeof ovX !== 'undefined' && ovX; if (!X || !X.length) return;
  const live = (i == null || i >= X.length) && forming && forming.t > X[X.length - 1].t;
  i = i == null || i < 0 || i >= X.length ? X.length - 1 : i; hudI = live ? null : i;
  const x = live ? forming : X[i], ch = (x.c / x.o - 1) * 100, k = 2 / 25, k2 = 2 / 40; let a = X[0].c, b2 = X[0].c;
  for (let j = 1; j <= i; j++) { a = X[j].c * k + a * (1 - k); b2 = X[j].c * k2 + b2 * (1 - k2); }
  $('hud').innerHTML = `<span class="t">${SYM}.P · ${CTF === '1d' ? '1D' : CTF}</span> <span class="m">${bg(x.t)}${live ? ' · на живо' : ''}</span><br>`
    + `O <b>${fmt(x.o)}</b> H <b>${fmt(x.h)}</b> L <b>${fmt(x.l)}</b> C <b class="${ch >= 0 ? 'L' : 'S'}">${fmt(x.c)}</b> <span class="${ch >= 0 ? 'L' : 'S'}">${pct(ch)}</span><br>`
    + (amsOn() ? `<span class="e1">EMA 24 ${fmt(a)}</span> · <span class="e2">EMA 39 ${fmt(b2)}</span><br><span class="m">↓↑ стрелки = твоят код · ┄ сделки на бота (посочи ги)</span>` : '<span class="m">┄ сделки на бота (посочи ги) · стратегията се пуска от Инструменти</span>');
  const h2 = $('hud2'); if (!amsOn()) return; h2.style.top = (chart.panes()[0].getHeight() + 8) + 'px';
  h2.innerHTML = `<span class="t">WINDOW</span> <span class="k">%K ${x.k == null ? '–' : fmt(x.k, 1)}</span> · <span class="d">%D ${x.d == null ? '–' : fmt(x.d, 1)}</span> <span class="m">· зони 77 / 25</span>`;
}
chart.subscribeCrosshairMove(p => { const i = p && p.logical != null ? Math.round(p.logical) : null; if (i !== hudI) hud(i); });
const markers = LW.createSeriesMarkers(candles, []);

// ---------- overlays: volume profile, liquidation heat, liquidity (stop pools), walls, bot stop ----------
const OV = (() => { try { return Object.assign({ vp: true, liq: true, pool: true, wall: true, stop: true, book: true, ict: true, ta: true, ivw: true, ams: false }, JSON.parse(localStorage.getItem('ams_ov') || '{}')); } catch { return { vp: true, liq: true, pool: true, wall: true, stop: true }; } })();
const cv = document.createElement('canvas'); cv.className = 'ov'; $('chart').appendChild(cv);
window.amsSetLines = () => setLines();
window.ams = { get mark() { return mark; }, get tf() { return CTF; }, setTF: tf => TFMS[tf] ? setCTF(tf) : null, get sym() { return SYM; }, setSym, symbols, isBTC, isFx, symName, pf, sdec, bn: p => api('fapi', p), last: s => s === SYM ? mark : (TKR.get(s) ? +TKR.get(s).lastPrice : null), seedTickers: () => window.amsTickers(p => api('fapi', p)), tfs: () => Object.keys(TFMS), chart, candles, get ovX() { return ovX; }, redraw: () => drawOv(), myStep: () => myStep(), get bot() { return bot; }, get optB() { return optB; }, setLayer: (k, l) => setLayer(k, l), CFG, acctPnl: () => acctPnl(), fmt, pct, esc, klinesN, setIdea: v => { idea = v; setLines(); } };
const showLayer = (k, keep) => { for (const b of document.querySelectorAll('.ly')) { b.classList.toggle('on', b.dataset.l === k); b.setAttribute('aria-selected', b.dataset.l === k); }
  for (const d of document.querySelectorAll('.layer')) d.classList.toggle('on', d.dataset.l === k); if (keep !== false) { try { localStorage.setItem('ams_layer', k); } catch {} } requestAnimationFrame(() => window.amsRedraw && window.amsRedraw());
  const P = { bot: ['stop'], ict: ['ict', 'ta', 'pool', 'stop'], of: ['vp', 'liq', 'book', 'stop'], opt: ['wall', 'ivw', 'stop'], macro: ['stop'], quant: ['stop'] }[k] || ['stop'];
  for (const key of Object.keys(OV)) if (key !== 'ams') OV[key] = P.includes(key);   // the chart shows what the open level talks about (the strategy add-on is yours to switch)
  document.querySelectorAll('.tg').forEach(b => { b.classList.toggle('on', !!OV[b.dataset.k]); b.setAttribute('aria-pressed', !!OV[b.dataset.k]); });
  if (typeof setLines === 'function' && ovX) { setLines(); drawOv(); } window.dispatchEvent(new CustomEvent('amslayer', { detail: k })); };
document.querySelectorAll('.ly').forEach(b => b.addEventListener('click', () => showLayer(b.dataset.l)));
window.amsShowLayer = k => { const b = document.querySelector('.ly[data-l="' + k + '"]'); if (b && b.hidden && !document.body.classList.contains('panels')) return sideFor(); showLayer(k, false); };   // the tabs on top (index.html): they show a level, but the panel beside the chart remembers only what you picked in it
queueMicrotask(() => showLayer((() => { try { return localStorage.getItem('ams_layer') || 'bot'; } catch { return 'bot'; } })()));   // after the whole script is set up window.amsDebug = { swings: (...a) => swings(ovX, ...a), stopAdvice: (...a) => stopAdvice(...a) };
let ovX = null, botTr = [], ovLines = [], walls = null, botStop = null, raf = 0;
const drawOv = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paintOv); };
let userMoved = false;   // until you scroll or zoom yourself, keep the last ~140 candles in view
for (const ev of ['wheel', 'mousedown', 'touchstart']) $('chart').addEventListener(ev, () => { userMoved = true; }, { passive: true });
const fitRecent = () => { if (!userMoved && ovX) chart.timeScale().setVisibleLogicalRange({ from: ovX.length - 140, to: ovX.length + 6 }); };
// like TradingView: a plus at the right end of the crosshair line; it sets an alert or a horizontal line at that price
{ const host = $('chart'), pb = document.createElement('button'), pm = document.createElement('div'); let pv = null, ht = 0;
  pb.type = 'button'; pb.className = 'cplus'; pb.hidden = true; pb.title = 'Аларма или линия на тази цена'; pb.setAttribute('aria-label', 'Аларма или линия на тази цена'); pb.setAttribute('aria-haspopup', 'menu');
  pb.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.2v7.6M1.2 5h7.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  pm.className = 'cpmenu'; pm.hidden = true; pm.setAttribute('role', 'menu');
  // on the plus the mouse has left the chart, so the chart hides its own line and price: these two stand in for them
  const hl = document.createElement('i'), lb = document.createElement('b'), vl = document.createElement('i'), tl = document.createElement('b'); let lx = null, lt = null;
  hl.className = 'cpline'; lb.className = 'cplabel'; vl.className = 'cpvline'; tl.className = 'cptime'; hl.hidden = lb.hidden = vl.hidden = tl.hidden = true; host.append(hl, vl, lb, tl, pb, pm);
  const hold = on => { hl.hidden = lb.hidden = !on; vl.hidden = !on || lx == null; tl.hidden = !on || lx == null || lt == null; if (!on) return; const w = candles.priceScale().width(), y = parseFloat(pb.style.top) + 10, th = chart.timeScale().height();
    hl.style.top = y + 'px'; hl.style.right = w + 'px'; lb.style.top = (y - 9) + 'px'; lb.style.width = w + 'px'; lb.textContent = pv.toFixed(sdec());
    if (lx != null) { vl.style.left = lx + 'px'; vl.style.bottom = th + 'px'; tl.style.left = lx + 'px'; tl.style.bottom = Math.max(0, th - 22) / 2 + 'px'; if (lt != null) tl.textContent = bg(lt * 1000); } };   // the hour under the chart stays too
  pb.addEventListener('pointerenter', () => hold(true)); pb.addEventListener('pointerleave', () => { if (pm.hidden) hold(false); });
  const close = () => { pm.hidden = true; pb.hidden = true; hold(false); };
  chart.subscribeCrosshairMove(p => { if (!pm.hidden || pb.matches(':hover')) return; clearTimeout(ht); if (PREF.plus === false) { pb.hidden = true; return; }
    const y = p && p.point && (p.paneIndex == null || p.paneIndex === 0) && p.point.y <= chart.panes()[0].getHeight() ? p.point.y : null, v = y == null ? null : candles.coordinateToPrice(y);
    if (v == null) { ht = setTimeout(() => { if (pm.hidden && !pb.matches(':hover')) pb.hidden = true; }, touchy ? 250 : 60); return; }   // just long enough for the mouse to step onto it
    pv = +v.toFixed(sdec()); lx = p.point.x; lt = typeof p.time === 'number' ? p.time : null; pb.hidden = false; pb.style.top = (y - 10) + 'px'; pb.style.right = (candles.priceScale().width() + 3) + 'px'; });
  const openMenu = at => { if (pv == null) return; const s = pf(pv), ic = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
    pm.innerHTML = `<button type="button" role="menuitem" data-c="alert">${ic('M4 11V7.5a4 4 0 0 1 8 0V11l1.2 1.5H2.8zM6.5 14h3')}Аларма на ${s}</button><button type="button" role="menuitem" data-c="line">${ic('M2 8h12')}Хоризонтална линия на ${s}</button><hr><button type="button" role="menuitem" data-c="all">${ic('M3 4.5h10M3 8h10M3 11.5h10')}Всички аларми</button>`;
    pm.hidden = false; hold(true);
    if (at) { pm.style.right = 'auto'; pm.style.left = Math.max(4, Math.min(at.x + 6, host.clientWidth - pm.offsetWidth - 6)) + 'px'; pm.style.top = Math.max(4, Math.min(at.y + 6, host.clientHeight - pm.offsetHeight - 6)) + 'px'; }
    else { pm.style.left = 'auto'; pm.style.right = pb.style.right; pm.style.top = Math.max(4, Math.min(parseFloat(pb.style.top) + 24, host.clientHeight - pm.offsetHeight - 6)) + 'px'; }
    pm.querySelector('button').focus(); };
  pb.addEventListener('click', () => openMenu(null));
  // like TradingView: the plus lives only while the mouse is over the candles. Out of that area, over WINDOW, between the two, or out of the browser window, it goes at once
  let touchy = false; const inPane = e => { const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return x >= 0 && x <= chart.timeScale().width() && y >= 0 && y <= chart.panes()[0].getHeight(); };
  const gone = () => { if (!pm.hidden || pb.hidden) return; clearTimeout(ht); pb.hidden = true; hold(false); };
  addEventListener('pointermove', e => { touchy = e.pointerType === 'touch'; if (!touchy && !inPane(e)) gone(); }, { passive: true });
  const goneM = () => { if (!touchy) gone(); };   // a finger has no "left the window": on touch the plus keeps its own timing
  document.addEventListener('mouseleave', goneM); document.documentElement.addEventListener('mouseleave', goneM); addEventListener('mouseout', e => { if (!e.relatedTarget) goneM(); }); addEventListener('blur', gone);
  // right click: the same menu at the mouse, never the browser's own menu
  host.addEventListener('contextmenu', e => { e.preventDefault(); const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (pm.contains(e.target) || x > chart.timeScale().width() || y > chart.panes()[0].getHeight()) return; const v = candles.coordinateToPrice(y); if (v == null) return;
    pv = +v.toFixed(sdec()); lx = x; const lg = chart.timeScale().coordinateToLogical(x), bar = lg == null || !ovX ? null : ovX[Math.round(lg)]; lt = bar ? bar.t / 1000 : null;
    pb.hidden = false; pb.style.top = (y - 10) + 'px'; pb.style.right = (candles.priceScale().width() + 3) + 'px'; openMenu({ x, y }); });
  pm.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
    if (c === 'alert' && window.amsAlerts) window.amsAlerts.add(pv); else if (c === 'line' && window.amsDrawAdd) window.amsDrawAdd('hline', pv); else if (c === 'all' && window.amsAlerts) window.amsAlerts.open(); close(); });
  addEventListener('pointerdown', e => { if (!pm.hidden && !pm.contains(e.target) && !pb.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !pm.hidden) close(); }); }
// like TradingView: "авто" under the price scale. On = the scale follows the candles; off = the chart moves freely up and down.
// Only the scale of the candles: WINDOW and the indicator panes keep their own.
{ const ab = document.createElement('button'), ps = () => candles.priceScale(); ab.type = 'button'; ab.className = 'cauto'; ab.textContent = 'авто'; $('chart').appendChild(ab);
  const sync = () => { const on = ps().options().autoScale !== false; ab.style.width = Math.max(36, ps().width() - 8) + 'px'; if (ab._on === on) return; ab._on = on; ab.classList.toggle('on', on); ab.setAttribute('aria-pressed', String(on));
    ab.title = on ? 'Авто е включено: скалата на цената сама следва свещите. Натисни, за да местиш графиката свободно нагоре и надолу. Важи само за графиката, не за прозорците отдолу.' : 'Авто е изключено: местиш графиката свободно. Натисни, за да се нагласи пак сама по свещите.'; };
  ab.addEventListener('click', () => { ps().applyOptions({ autoScale: !ab._on }); sync(); });
  setInterval(sync, 250); sync(); }   // dragging the price scale turns it off by itself, a double click on the scale turns it on: the button shows which
chart.timeScale().subscribeVisibleLogicalRangeChange(drawOv); chart.subscribeCrosshairMove(drawOv); new ResizeObserver(() => { fitRecent(); drawOv(); if (ovX) hud(hudI); }).observe($("chart"));
// Dragging the border between the price and WINDOW, or the price axis, moves the chart without telling anyone: watch its layout every frame
// and repaint in that same frame, so the arrows, drawings and positions move together with the candles instead of catching up later.
{ let sig = '', hs = '', rows = 0;
  const check = () => { if (!ovX || document.body.classList.contains('panels')) return; let h, s;
    try { h = chart.panes().map(x => x.getHeight()).join(','); s = h + '|' + chart.timeScale().width() + '|' + candles.priceToCoordinate(1e4) + '|' + candles.priceToCoordinate(1e5); } catch (e) { return; }
    if (s === sig) return; sig = s; cancelAnimationFrame(raf); paintOv(); if (h !== hs) { hs = h; hud(hudI); if (window.amsDrawFit) window.amsDrawFit(); if (window.amsInd) window.amsInd.fit(); keepWin(); } };
  let kw = 0; const keepWin = () => { clearTimeout(kw); kw = setTimeout(() => { try { if (!amsOn() || performance.now() < 8000 || kS.getPane().paneIndex() !== 1) return; const p = chart.panes(), tot = p.reduce((s, q) => s + q.getHeight(), 0), v = p[1].getHeight(); if (tot > 300 && v >= 60) localStorage.setItem('ams_winh', String(v)); } catch (e) {} }, 700); };   /* remembered a moment after the border stops moving */
  const ro = new ResizeObserver(check);   // fires after the chart has resized its panes and before the browser paints: the same frame, no catching up
  const watch = () => { requestAnimationFrame(watch); const tr = document.querySelectorAll('#chart tr'); if (tr.length !== rows) { rows = tr.length; ro.disconnect(); tr.forEach(r => ro.observe(r)); } check(); };
  requestAnimationFrame(watch); }
document.querySelectorAll('.tg').forEach(b => { b.classList.toggle('on', !!OV[b.dataset.k]); b.setAttribute('aria-pressed', !!OV[b.dataset.k]);
  b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') === 'true') { amsTip(b); return; } OV[b.dataset.k] = !OV[b.dataset.k]; b.classList.toggle('on', OV[b.dataset.k]); b.setAttribute('aria-pressed', OV[b.dataset.k]);
    if (b.dataset.k === 'ict' && OV.ict && !OV.ta) { OV.ta = true; const t = document.querySelector('.tg[data-k=ta]'); if (t) { t.classList.add('on'); t.setAttribute('aria-pressed', true); } }   // ICT switches Технически анализ on with it
    try { localStorage.setItem('ams_ov', JSON.stringify(OV)); } catch {} if (b.dataset.k === 'ams') applyStrat(); setLines(); drawOv(); }); });
// "AMS стратегия" add-on (Инструменти): the arrows and EMA lines on top, the WINDOW pane below and the weekly SNS arrows, all at once.
// Off = a clean chart; the bot keeps working either way.
let lastMk = [];
function applyStrat() {
  const on = amsOn(), inMain = kS.getPane().paneIndex() === 0;
  for (const s of [e24, e39, kS, dS]) s.applyOptions({ visible: on });
  if (on && inMain) { const n = chart.panes().length; kS.moveToPane(n); dS.moveToPane(n); const wp = chart.panes()[n]; if (n > 1 && wp && wp.moveTo) wp.moveTo(1);   /* indicators may already have panes: WINDOW gets its own, right under the price */
    chart.panes()[1].setHeight(winH()); lockOsc(); }
  if (!on && !inMain) { kS.moveToPane(0); dS.moveToPane(0); }   // an empty pane goes away by itself
  markers.setMarkers(on ? lastMk : []);
  $('hud2').style.display = on ? '' : 'none';
  if (ovX) { hud(hudI); drawOv(); }
  setTimeout(() => window.amsDrawFit && window.amsDrawFit(), 60);   // the drawing bar must end above the WINDOW pane
}
applyStrat();

function swings(X, n = 3, keep = 3) {   // swing highs/lows that price has not run through yet = where the crowd's stops sit
  const hi = [], lo = [], N = X.length;
  for (let i = Math.max(n, N - 400); i < N - n; i++) {
    let H = true, L = true; for (let j = 1; j <= n; j++) { H = H && X[i].h > X[i - j].h && X[i].h >= X[i + j].h; L = L && X[i].l < X[i - j].l && X[i].l <= X[i + j].l; }
    if (H) { let ok = true; for (let j = i + 1; j < N; j++) if (X[j].h > X[i].h) { ok = false; break; } if (ok) hi.push(X[i].h); }
    if (L) { let ok = true; for (let j = i + 1; j < N; j++) if (X[j].l < X[i].l) { ok = false; break; } if (ok) lo.push(X[i].l); }
  }
  const group = a => { const out = []; for (const p of a.sort((x, y) => x - y)) { const g = out.find(o => Math.abs(o.p - p) / p < 0.004); if (g) { g.p = Math.max(g.p, p); g.n++; } else out.push({ p, n: 1 }); } return out; };
  const c = X[N - 1].c;
  return { up: group(hi).filter(o => o.p > c).sort((a, b) => a.p - b.p).slice(0, keep), dn: group(lo).filter(o => o.p < c).sort((a, b) => b.p - a.p).slice(0, keep) };
}

function bookWalls(side) {   // biggest resting limit orders in the live order book ("стени"), from the live recorder
  const bk = window.amsLive && window.amsLive.data.book; if (!bk || !bk.b) return [];
  const rows = side === 'b' ? bk.b : bk.a; if (!rows.length) return [];
  const med = [...rows.map(r => r[1])].sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  return rows.filter(r => r[1] >= Math.max(20, med * 8)).sort((a, b) => b[1] - a[1]).slice(0, 1).map(([p, q]) => ({ p, q }));
}
function stopAdvice(side, entry, sl, atr) {   // Varchev: stops cluster ("сноп") just beyond obvious highs/lows -> keep our stop outside the сноп, smaller size
  if (!ovX || !atr) return null;
  const s = swings(ovX, 3, 12), near = [];
  for (const o of side === 'long' ? s.dn : s.up) near.push({ p: o.p, what: o.n > 1 ? `сноп стопове зад ${o.n} дъна/върха` : 'сноп стопове на тълпата' });
  for (const w of bookWalls(side === 'long' ? 'b' : 'a')) near.push({ p: w.p, what: `стена от ${fmt(w.q)} BTC в книгата` });
  const hit = near.filter(o => (side === 'long' ? o.p < entry : o.p > entry) && Math.abs(o.p - sl) <= 0.5 * atr);
  if (!hit.length) return null;
  const nsl = side === 'long' ? Math.min(...hit.map(o => o.p)) - 0.5 * atr : Math.max(...hit.map(o => o.p)) + 0.5 * atr, d = Math.abs(entry - nsl);
  if (d > 4 * atr) return null;
  return { hit, sl: nsl, d };
}
let stopAdv = null, ict = null, idea = null;

// ---------- ICT on the 4h candles: bullish fair value gaps, liquidity sweeps, SMT with ETH ----------
// Only bullish FVGs are drawn. The fair test (Quant tab: the entry candle's own stop counts, and each case is measured against what a random price
// would give from where that candle closed) finds no edge for any ICT zone since 2019, bullish FVGs included, so a zone describes price but does not vote; bearish FVGs (50%)
// and order blocks (49–51%) had no edge, so they are not shown.
function computeICT(X, E) {
  const N = X.length, c = X[N - 1].c, a = X[N - 1].atr || 1, from = Math.max(12, N - 400), fvg = [];
  for (let i = from; i < N; i++) {
    const A = X[i - 2], B = X[i], at = X[i].atr || a;
    if (B.l > A.h && B.l - A.h >= 0.2 * at) fvg.push({ kind: 'FVG', dir: 'bull', i: i - 1, bot: A.h, top: B.l });
  }
  for (const z of fvg) {   // shrink as price trades into the gap, drop when filled
    for (let j = z.i + 2; j < N && !z.gone; j++) {
      if (z.dir === 'bull') { z.top = Math.min(z.top, X[j].l); if (X[j].l <= z.bot) z.gone = true; }
      else { z.bot = Math.max(z.bot, X[j].h); if (X[j].h >= z.top) z.gone = true; }
    }
    if (z.top - z.bot < 0.1 * a) z.gone = true;
  }
  const near = (arr, n) => { const live = arr.filter(z => !z.gone), dist = z => c > z.top ? c - z.top : c < z.bot ? z.bot - c : 0;
    const uniq = []; for (const z of live.sort((p, q) => dist(p) - dist(q))) if (!uniq.some(u => u.kind === z.kind && u.dir === z.dir && Math.max(u.bot, z.bot) < Math.min(u.top, z.top))) uniq.push(z);
    return uniq.slice(0, n).map(z => ({ ...z, d: dist(z), inside: dist(z) === 0 })); };
  const F = near(fvg, 6), O = [], F2 = [];
  const inZ = [...F, ...O].filter(z => z.inside);
  if (inZ.length) { const z = inZ[0], bull = z.dir === 'bull';
    F2.push({ n: 'Цената е в зона', v: `${z.kind} ${fmt(z.bot)}–${fmt(z.top)}`, f: 'n', s: 0,
      w: 'бича празнина (FVG). Честният тест от 2019 насам (Quant) не намира предимство пред случайното, затова не гласува за посока' }); }
  else { const z = [...F, ...O].sort((p, q) => p.d - q.d)[0];
    F2.push({ n: 'Най-близка зона', v: z ? `${z.kind} ${pct((z.dir === 'bull' ? z.top : z.bot) / c * 100 - 100, 1)}` : 'няма', f: 'n', s: 0,
      w: z ? `${z.dir === 'bull' ? 'бича' : 'меча'} ${z.kind} ${fmt(z.bot)}–${fmt(z.top)}; цената не е в нея` : 'няма отворени бичи FVG наблизо' }); }
  // sweeps: a crowd stop pool from before the last 3 candles that was taken and price closed back
  const s0 = swings(X.slice(0, N - 3), 3, 12); let sweep = null;
  for (let i = N - 3; i < N && !sweep; i++) {
    for (const o of s0.up) if (X[i].h > o.p && X[N - 1].c < o.p) { sweep = { dir: 'up', p: o.p }; break; }
    for (const o of s0.dn) if (!sweep && X[i].l < o.p && X[N - 1].c > o.p) { sweep = { dir: 'dn', p: o.p }; break; }
  }
  const s1 = swings(X, 3, 3), up = s1.up[0], dn = s1.dn[0];
  if (sweep) F2.push({ n: 'Изметена ликвидност', v: `${sweep.dir === 'up' ? 'над' : 'под'} ${fmt(sweep.p)}`, f: sweep.dir === 'up' ? 'short' : 'long', s: sweep.dir === 'up' ? -0.7 : 0.7,
    w: sweep.dir === 'up' ? 'взеха стоповете над върха и затвориха обратно под него: често следва спад' : 'взеха стоповете под дъното и затвориха обратно над него: често следва ръст' });
  else { const du = up ? up.p / c - 1 : Infinity, dd = dn ? 1 - dn.p / c : Infinity, f = isFinite(du) && isFinite(dd) && Math.min(du, dd) < 0.04 ? (du < dd * 0.5 ? 'long' : dd < du * 0.5 ? 'short' : 'n') : 'n';
    F2.push({ n: 'Ликвидност (стопове на тълпата)', v: `${up ? '+' + fmt(du * 100, 1) + '%' : '–'} / ${dn ? '−' + fmt(dd * 100, 1) + '%' : '–'}`, f, s: f === 'long' ? 0.3 : f === 'short' ? -0.3 : 0,
      w: `над ${up ? fmt(up.p) : '–'}, под ${dn ? fmt(dn.p) : '–'}; ` + (f === 'long' ? 'горните са много по-близо: магнит нагоре' : f === 'short' ? 'долните са много по-близо: магнит надолу' : !isFinite(du) || !isFinite(dd) ? 'от едната страна няма стопове наблизо' : 'няма ясен магнит') }); }
  // SMT: last 10 candles vs the 50 before, BTC against ETH
  if (E.length >= 60) {
    const em = new Map(E.map(e => [e.t, e])), pair = X.slice(-60).map(x => [x, em.get(x.t)]).filter(p => p[1]);
    if (pair.length >= 55) {
      const r = pair.slice(-10), p = pair.slice(0, -10), mx = (a, k, f) => Math.max(...a.map(q => q[k][f])), mn = (a, k, f) => Math.min(...a.map(q => q[k][f]));
      const bHH = mx(r, 0, 'h') > mx(p, 0, 'h'), eHH = mx(r, 1, 'h') > mx(p, 1, 'h'), bLL = mn(r, 0, 'l') < mn(p, 0, 'l'), eLL = mn(r, 1, 'l') < mn(p, 1, 'l');
      const bear = bHH !== eHH, bull = bLL !== eLL;
      F2.push({ n: 'SMT: BTC срещу ETH', v: bear && !bull ? 'меча' : bull && !bear ? 'бича' : bear && bull ? 'смесена' : 'няма', f: bear && !bull ? 'short' : bull && !bear ? 'long' : 'n', s: bear && !bull ? -0.5 : bull && !bear ? 0.5 : 0,
        w: bear ? `${bHH ? 'BTC' : 'ETH'} направи нов връх, а ${bHH ? 'ETH' : 'BTC'} не: слабост нагоре` + (bull ? '; и при дъната не са съгласни' : '')
          : bull ? `${bLL ? 'BTC' : 'ETH'} направи ново дъно, а ${bLL ? 'ETH' : 'BTC'} не: слабост надолу, често дъно` : 'BTC и ETH са съгласни (последните 10 свещи срещу 50 преди тях)' });
    }
  }
  return { fvg: F, ob: O, factors: F2 };
}
let ictS = null;   // ICT for the chosen contract when it is not BTC
const curICT = () => isBTC() ? ict : (ictS && ictS.sym === SYM ? ictS : null);
function renderICT() {
  if (!ict) return;
  setLayer('ict', ict.factors); if (!isBTC()) return renderZones();
  renderZones();
}
function renderZones() {
  const I = curICT(); if (!I) { $('ictzones').innerHTML = '<p class="note">Смятам зоните…</p>'; return; }
  const fmt = v => isBTC() ? Number(v).toLocaleString('bg-BG', { maximumFractionDigits: 0 }) : pf(v), ict = I, c = I.c, rows = [...ict.fvg, ...ict.ob].sort((p, q) => p.d - q.d).slice(0, 8);
  $('ictzones').innerHTML = rows.length ? rows.map(z => `<div class="z"><span class="k ${z.dir === 'bull' ? 'L' : 'S'}" title="в честния тест от 2019 насам: без предимство пред случайното">${z.kind} ${z.dir === 'bull' ? 'бича' : 'меча'}</span><b>${fmt(z.bot)}–${fmt(z.top)}</b><small>${z.inside ? 'цената е вътре' : pct(((z.dir === 'bull' ? z.top : z.bot) / c - 1) * 100, 1)}</small></div>`).join('')
    : '<p class="note">Няма отворени зони в последните 400 свещи.</p>';
}
let linesKey = '', ivw = null;
function setLines() {   // horizontal levels as price lines on the candle series; rebuilt only when they change, so the labels never blink
  const want = [];
  const dp = Math.pow(10, sdec()), add = (price, color, title, style = 2) => want.push({ price: isBTC() ? Math.round(price) : Math.round(price * dp) / dp, color, title, lineStyle: style, lineWidth: 1, axisLabelVisible: true });
  if (!ovX) return;
  if (OV.pool) { const s = swings(ovX, 3, 2); for (const o of s.up) add(o.p, '#8b8f96', `сноп стопове на шортове${o.n > 1 ? ' ×' + o.n : ''}`); for (const o of s.dn) add(o.p, '#8b8f96', `сноп стопове на лонгове${o.n > 1 ? ' ×' + o.n : ''}`); }
  const B = isBTC();   // option walls, the bot's stop, the order book and your idea are BTC prices: on another contract they would be nonsense
  if (B && OV.wall && walls) { if (walls.c) add(walls.c, '#4c8dff', 'кол стена', 1); if (walls.p) add(walls.p, '#4c8dff', 'пут стена', 1); if (walls.pain) add(walls.pain, '#4c8dff', 'max pain', 3); }
  if (B && OV.ivw && ivw) for (const k of [2, 1, -1, -2]) add(ivw.ref + k * ivw.s, '#b388ff', `IV ${k > 0 ? '+' : '−'}${Math.abs(k)}σ днес`, k % 2 ? 2 : 3);   // options-implied move for today, from the day's open
  if (B && OV.stop && botStop) add(botStop.p, '#f6465d', botStop.t, 2);
  if (window.amsAlerts && window.amsAlerts.list) for (const a of window.amsAlerts.list(SYM)) add(a.p, amsC('acc'), 'аларма', 3);   // your price alerts stand on the chart until they ring
  if (B && OV.stop && stopAdv) add(stopAdv.sl, amsC('acc'), 'стоп зад сноповете', 1);
  if (B && idea) { add(idea.e, amsC('ink'), 'идея: вход', 2); add(idea.sl, '#f6465d', 'идея: стоп', 2); add(idea.tp, '#0ecb81', 'идея: цел', 2); }
  if (B && OV.book) { for (const w of bookWalls('b')) add(w.p, amsC('acc2'), `стена купувачи ${fmt(w.q)} BTC`, 0); for (const w of bookWalls('a')) add(w.p, amsC('acc2'), `стена продавачи ${fmt(w.q)} BTC`, 0); }
  const key = JSON.stringify(want); if (key === linesKey) return; linesKey = key;
  for (const l of ovLines) candles.removePriceLine(l); ovLines = want.map(o => candles.createPriceLine(o));
}

function paintOv() {
  const el = $('chart'), dpr = devicePixelRatio || 1, W = chart.timeScale().width(), H = chart.panes()[0].getHeight();
  cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const X = ovX, rg = chart.timeScale().getVisibleLogicalRange(); if (!X || !rg) return;
  const a = Math.max(0, Math.floor(rg.from)), b = Math.min(X.length - 1, Math.ceil(rg.to)); if (b - a < 5) return;
  const Y = p => candles.priceToCoordinate(p);
  let lo = Infinity, hi = -Infinity; for (let i = a; i <= b; i++) { lo = Math.min(lo, X[i].l); hi = Math.max(hi, X[i].h); }
  const NB = 64, step = (hi - lo) / NB, bin = p => Math.min(NB - 1, Math.max(0, Math.floor((p - lo) / step)));
  const ict = curICT();   // on another contract the zones are drawn only on its 4h chart, where they were found
  if (OV.ict && ict && (isBTC() || (CTF === '4h' && ict.src === ovX))) {   // FVG and order block zones, from where they formed to now
    const xs = i => chart.timeScale().logicalToCoordinate(i);
    g.font = '10px JetBrains Mono, monospace'; g.textBaseline = 'top';
    for (const z of [...ict.fvg, ...ict.ob]) {
      const y0 = Y(z.top), y1 = Y(z.bot); if (y0 == null || y1 == null) continue;
      let x0 = xs(z.i); if (x0 == null) continue; x0 = Math.max(0, x0); if (x0 > W) continue;
      const bull = z.dir === 'bull', isOB = z.kind === 'OB';
      g.fillStyle = bull ? `rgba(14,203,129,${isOB ? .12 : .06})` : `rgba(246,70,93,${isOB ? .12 : .06})`; g.fillRect(x0, y0, W - x0, Math.max(1, y1 - y0));
      g.strokeStyle = bull ? 'rgba(14,203,129,.38)' : 'rgba(246,70,93,.38)'; g.setLineDash(isOB ? [] : [3, 3]); g.strokeRect(x0 + 0.5, y0 + 0.5, W - x0 - 1, Math.max(1, y1 - y0 - 1)); g.setLineDash([]);
      g.fillStyle = bull ? '#0ecb81' : '#f6465d'; g.fillText(z.kind, x0 + 4, y0 + 2);
    }
    g.textBaseline = 'alphabetic';
  }
  if (OV.ta && window.amsTA) window.amsTA.paint(g, X, { a, b, W, H, Y, xs: i => chart.timeScale().logicalToCoordinate(i), mark });   // Технически анализ (ta_view.js)
  if (OV.pool) {   // Varchev's "снопове": the crowd's stop-losses sit just beyond each obvious high/low; band = level to level + 0.5 ATR
    const atr = X[X.length - 1].atr || 0, s = swings(X, 3, 2); g.font = '10px JetBrains Mono, monospace';
    for (const [o, up] of [...s.up.map(o => [o, true]), ...s.dn.map(o => [o, false])]) {
      const y0 = Y(up ? o.p + 0.5 * atr : o.p), y1 = Y(up ? o.p : o.p - 0.5 * atr); if (y0 == null || y1 == null) continue;
      g.fillStyle = amsA('acc2', .10); g.fillRect(0, y0, W, Math.max(2, y1 - y0));
      g.strokeStyle = amsA('acc2', .35); g.setLineDash([2, 3]); g.strokeRect(0.5, y0 + 0.5, W - 1, Math.max(1, y1 - y0 - 1)); g.setLineDash([]);
      g.fillStyle = amsA('acc2', .8); g.textBaseline = 'middle'; g.fillText(up ? 'сноп стопове (шортове)' : 'сноп стопове (лонгове)', 8, (y0 + y1) / 2); g.textBaseline = 'alphabetic';
    }
  }
  if (OV.liq) {   // where 25x/50x/100x positions opened in the last 180 candles would be force-closed, if price has not been there yet
    const L = new Float64Array(NB), N = X.length, c = X[N - 1].c; let minAfter = Infinity, maxAfter = -Infinity;
    for (let i = N - 1; i >= Math.max(0, N - 180); i--) {
      for (const [lev, w] of [[25, 0.5], [50, 0.3], [100, 0.2]]) {
        const pl = X[i].c * (1 - 1 / lev), ps = X[i].c * (1 + 1 / lev);
        if (pl < minAfter && pl >= lo && pl <= hi) L[bin(pl)] += X[i].v * w;
        if (ps > maxAfter && ps >= lo && ps <= hi) L[bin(ps)] += X[i].v * w;
      }
      minAfter = Math.min(minAfter, X[i].l); maxAfter = Math.max(maxAfter, X[i].h);
    }
    const mx = Math.max(...L) || 1;
    for (let k = 0; k < NB; k++) if (L[k] > mx * 0.2) { const y0 = Y(lo + (k + 1) * step), y1 = Y(lo + k * step); if (y0 == null || y1 == null) continue;
      const a = (0.05 + 0.3 * (L[k] / mx)).toFixed(3), gr = g.createLinearGradient(W * 0.3, 0, W, 0);   // fades in towards now, like a liquidation heatmap
      gr.addColorStop(0, amsA('acc', 0)); gr.addColorStop(1, amsA('acc', a)); g.fillStyle = gr; g.fillRect(W * 0.3, y0, W * 0.7, Math.max(1, y1 - y0)); }
  }
  if (OV.vp) {   // volume profile of the visible candles, with point of control and 70% value area
    const V = new Float64Array(NB);
    for (let i = a; i <= b; i++) { const x = X[i], k0 = bin(x.l), k1 = bin(x.h), share = x.v / (k1 - k0 + 1); for (let k = k0; k <= k1; k++) V[k] += share; }
    const tot = V.reduce((s, x) => s + x, 0), mx = Math.max(...V) || 1, poc = V.indexOf(mx);
    let va = new Set([poc]), sum = mx, u = poc, d = poc;
    while (sum < tot * 0.7 && (u < NB - 1 || d > 0)) { const up = u < NB - 1 ? V[u + 1] : -1, dn = d > 0 ? V[d - 1] : -1; if (up >= dn) { u++; sum += V[u]; va.add(u); } else { d--; sum += V[d]; va.add(d); } }
    const maxW = W * 0.2;
    for (let k = 0; k < NB; k++) { const y0 = Y(lo + (k + 1) * step), y1 = Y(lo + k * step); if (y0 == null || y1 == null) continue; const w = maxW * V[k] / mx;
      g.fillStyle = k === poc ? amsA('acc', .75) : va.has(k) ? 'rgba(125,129,135,.42)' : 'rgba(125,129,135,.18)'; g.fillRect(W - w, y0 + 0.5, w, Math.max(1, y1 - y0 - 1)); }
    const yp = Y(lo + (poc + 0.5) * step);
    if (yp != null) { g.strokeStyle = amsA('acc', .55); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, yp); g.lineTo(W - maxW, yp); g.stroke(); g.setLineDash([]);
      g.fillStyle = amsC('acc'); g.font = '10px JetBrains Mono, monospace'; g.fillText('POC ' + fmt(lo + (poc + 0.5) * step), 6, yp - 4); }
  }
  if (botTr.length) {   // the bot's trades: a thin dotted line from entry to exit, small dots, the numbers only when you point at it
    const find = t => { if (t < X[0].t) return null; let lo = 0, hi = X.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (X[m].t <= t) lo = m; else hi = m - 1; } return lo; };
    const xs = i => chart.timeScale().logicalToCoordinate(i);
    for (const tr of botTr) {
      const i0 = find(tr.entryT - 1), i1 = tr.exitT ? find(tr.exitT - 1) : X.length - 1; if (i0 == null || i1 < a - 2 || i0 > b + 2) continue;
      const x0 = xs(i0), x1 = xs(i1), y0 = Y(tr.entry), y1 = Y(tr.exitT ? tr.exit : X[X.length - 1].c); if (x0 == null || x1 == null || y0 == null || y1 == null) continue;
      const col = !tr.exitT ? amsC('acc') : tr.pnl > 0 ? '#0ecb81' : '#f6465d', on = hudI != null && hudI >= i0 && hudI <= i1;
      g.strokeStyle = col; g.lineWidth = on ? 1.6 : 1; g.globalAlpha = on ? 1 : 0.55; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 1; g.lineWidth = 1.6; g.fillStyle = amsC('bg'); g.strokeStyle = amsC('acc'); g.beginPath(); g.arc(x0, y0, on ? 4.5 : 3.5, 0, 7); g.fill(); g.stroke();
      if (tr.exitT) { g.fillStyle = col; g.beginPath(); g.arc(x1, y1, on ? 4.5 : 3.5, 0, 7); g.fill(); }
      if (on) { const t = `${SIDE[tr.side]} ${fmt(tr.entry)} → ${tr.exitT ? (tr.pnl > 0 ? '+' : '') + fmt(tr.pnl) + ' $' : 'отворена'}`;
        g.font = '600 10.5px JetBrains Mono, monospace'; const w = g.measureText(t).width + 12, lx = Math.min(W - w - 4, Math.max(4, x1 + 8)), ly = y1 + (tr.side === 'short' ? 8 : -26);
        g.fillStyle = amsA('s1', .92); g.fillRect(lx, ly, w, 18); g.strokeStyle = col; g.lineWidth = 1; g.strokeRect(lx + 0.5, ly + 0.5, w - 1, 17); g.fillStyle = col; g.textBaseline = 'middle'; g.fillText(t, lx + 6, ly + 9.5); }
    }
    g.globalAlpha = 1;
  }
  if (amsOn() && snsMarks.length) {   // weekly SNS arrows, drawn like hand-drawn TradingView arrows: up at 45°, down at -45°, above the candles with their label
    const idx = new Map(X.map((x, i) => [x.t, i])), L = 44;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.font = '600 11px JetBrains Mono, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (const m of snsMarks) {
      const i = idx.get(m.t); if (i == null || i < a - 2 || i > b + 2) continue;
      const xe = chart.timeScale().logicalToCoordinate(i); if (xe == null) continue;
      let hi = -Infinity; for (let j = Math.max(0, i - 3); j <= Math.min(X.length - 1, i + 3); j++) hi = Math.max(hi, X[j].h);
      const yh = Y(hi); if (yh == null) continue;
      const tipY = m.up ? yh - 26 - L : yh - 26, tailY = m.up ? yh - 26 : yh - 26 - L, tipX = xe, tailX = xe - L;
      g.strokeStyle = m.color; g.lineWidth = 2.2; g.beginPath(); g.moveTo(tailX, tailY); g.lineTo(tipX, tipY); g.stroke();
      const ang = Math.atan2(tipY - tailY, tipX - tailX), hd = 11;
      g.beginPath(); g.moveTo(tipX - hd * Math.cos(ang - 0.5), tipY - hd * Math.sin(ang - 0.5)); g.lineTo(tipX, tipY); g.lineTo(tipX - hd * Math.cos(ang + 0.5), tipY - hd * Math.sin(ang + 0.5)); g.stroke();
      g.fillStyle = m.color; g.fillText(m.text, (tipX + tailX) / 2, Math.min(tipY, tailY) - 6);
    }
    g.restore();
  }
  if (window.amsDrawPaint) window.amsDrawPaint(g, W, H);   // your drawings (lines, boxes, Fibonacci, text)
  if (window.amsPosPaint) window.amsPosPaint(g, W, H);   // your long/short position tools on top
}
let stopLine = null, firstDraw = true, snsMarks = [];

// ---------- the forming (not yet closed) candle, live, like TradingView ----------
// The bot decides only on closed candles; this is just so the chart, the price label on the right and the indicators move with the market.
let forming = null, lastEma = null;
async function tickLive() {
  if (!ovX || (streamLive() && !isFx())) return;   // the live stream below brings the candle several times a second; this is the fallback when it is down
  if (isFx() && streamLive() && forming && forming.tf === CTF && Date.now() <= fxEnd(forming.t, CTF) && Date.now() - (forming.at || 0) < 20e3) return;   // a pair: the feed moves the price, the candle itself is read again every 20 s and when a new one starts
  const tf = CTF, sym = SYM;   // a request still in flight when the timeframe or the contract changes must not draw on the new chart
  try { const x = (await api('fapi', `/fapi/v1/klines?symbol=${sym}&interval=${tf}&limit=1`))[0]; if (tf !== CTF || sym !== SYM) return; const f = { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], tf };
    if (!forming || forming.tf !== tf || f.t !== forming.t || f.c !== forming.rc) forming = { ...f, rc: f.c }; forming.at = Date.now(); } catch (e) { return; }
  const L = window.amsLive && window.amsLive.data;   // every trade from the recorder, between the REST updates
  if (isBTC() && L && L.candles.size) { let m = null; for (const c of L.candles.values()) if (!m || c.t > m.t) m = c;
    if (m && m.t >= forming.t && Date.now() - m.t < 120e3) { forming.c = m.c; forming.h = Math.max(forming.h, m.c); forming.l = Math.min(forming.l, m.c); } }
  showForming();
}
function showForming() {
  if (!forming || !ovX || forming.tf !== CTF || forming.t <= ovX[ovX.length - 1].t) return;   // the bot has not loaded the new candle yet
  const t = forming.t / 1000;
  candles.update({ time: t, open: forming.o, high: forming.h, low: forming.l, close: forming.c });
  // your scripts are strategy() in Pine v4: TradingView calculates them only when a candle closes, so K/D and the EMAs stay on the last closed candle
  const lc = ovX[ovX.length - 1]; forming.k = lc.k; forming.d = lc.d;
  const el = $('px'), prev = +el.dataset.v || 0; el.textContent = pf(forming.c); el.dataset.v = forming.c;   // the header shows the same last price as the chart
  if (prev && prev !== forming.c) { el.classList.remove('up', 'dn'); void el.offsetWidth; el.classList.add(forming.c > prev ? 'up' : 'dn'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('up', 'dn'), 700); }
  if (hudI == null || hudI >= ovX.length - 1) hud(null);
  drawOv();   // no lockOsc here: a WINDOW scale stretched by hand stays stretched until a double click, as on TradingView
}
setInterval(tickLive, 2000);

// ---------- one live connection from this browser to Binance: the forming candle, the mark price with funding every second, the last price of every contract ----------
const TKR = new Map(); let sock = null, sockTf = '', sockSym = '', sockAt = 0, sockT0 = 0, tkrSeed = 0, fraf = 0;
function streamLive() { return Date.now() - (isFx() ? fxAt : sockAt) < 5000; } window.amsStreamLive = streamLive;
// Kraken's live feed for the currency pairs: the last price of all twelve. Open while a pair is on the chart, while the list of instruments is being read, or while a price alert waits on a pair
let fxSock = null, fxAt = 0, fxT0 = 0, fxWantUntil = 0; const fxLive = () => Date.now() - fxAt < 5000;
const fxWant = () => FXP.size > 0 && (isFx() || Date.now() < fxWantUntil || !!(window.amsAlerts && window.amsAlerts.list && [...FXP.keys()].some(k => window.amsAlerts.list(k).length)));
function fxOpenSock() {
  let ws; fxT0 = Date.now(); try { ws = new WebSocket('wss://ws.kraken.com/v2'); } catch (e) { return; } fxSock = ws; const by = new Map([...FXP].map(([k, [n]]) => [n, k]));
  ws.onopen = () => ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: [...by.keys()] } }));
  ws.onmessage = ev => { if (ws !== fxSock) return; let m; try { m = JSON.parse(ev.data); } catch (e) { return; } fxAt = Date.now(); if (m.channel !== 'ticker' || !Array.isArray(m.data)) return;   // the heartbeat every second keeps "live" true on a quiet market
    for (const d of m.data) { const k = by.get(d.symbol); if (!k || !(d.last > 0)) continue; const t = TKR.get(k) || { symbol: k, quoteVolume: '0' }; t.lastPrice = String(d.last); if (isFinite(d.change_pct)) t.priceChangePercent = (+d.change_pct).toFixed(3); TKR.set(k, t);
      if (k !== SYM) continue; onMark(+d.last, 0);
      if (forming && forming.tf === CTF && ovX && Date.now() <= fxEnd(forming.t, CTF)) { forming.c = +d.last; forming.h = Math.max(forming.h, forming.c); forming.l = Math.min(forming.l, forming.c); if (document.hidden) showForming(); else { cancelAnimationFrame(fraf); fraf = requestAnimationFrame(showForming); } } } };
  ws.onclose = ws.onerror = () => { if (ws === fxSock) fxSock = null; };
}
// the 24h numbers of every contract: read once over REST, then kept fresh by the stream (market.js and world.js draw from this)
window.amsTickers = async get => { if (!TKR.size || !(Date.now() - sockAt < 5000) || Date.now() - tkrSeed > 900e3) { for (const x of await get('/fapi/v1/ticker/24hr')) TKR.set(x.symbol, x); tkrSeed = Date.now(); if (FXP.size) { try { for (const [k, v] of await fxTick()) if (!TKR.has(k) || !fxLive()) TKR.set(k, v); } catch (e) {} } } if (FXP.size) fxWantUntil = Date.now() + 120e3; return [...TKR.values()]; };
function openStream() {
  let ws; sockTf = CTF; sockSym = SYM; sockT0 = Date.now(); const s = sockSym.toLowerCase();
  try { ws = new WebSocket('wss://fstream.binance.com/market/stream?streams=' + (isFx() ? '' : `${s}@kline_${sockTf}/${s}@markPrice@1s/`) + '!miniTicker@arr'); } catch (e) { return; }
  sock = ws;
  ws.onmessage = ev => { if (ws !== sock) return; let d; try { d = JSON.parse(ev.data).data; } catch (e) { return; } if (!d) return; sockAt = Date.now();
    if (d.e === 'kline') { const k = d.k; if (k.i !== CTF || d.s !== SYM || !ovX) return; forming = { t: +k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, rc: +k.c, tf: k.i };
      if (document.hidden) showForming(); else { cancelAnimationFrame(fraf); fraf = requestAnimationFrame(showForming); } }
    else if (d.e === 'markPriceUpdate') { if (d.s === SYM) { onMark(+d.p, +d.T); if (d.r !== '' && isFinite(+d.r)) $('fund').textContent = pct(+d.r * 100, 4); } }   // funding every second, as Binance shows it
    else if (Array.isArray(d)) for (const x of d) {
      if (x.s === SYM && +x.o) { const pc = (+x.c / +x.o - 1) * 100; $('chg').textContent = pct(pc); $('chg').style.color = pc >= 0 ? 'var(--up)' : 'var(--dn)'; }   // the 24h change every second (last price against 24 hours ago, Binance's own number), whether or not the market table is loaded
      const k = TKR.get(x.s); if (!k) continue; k.lastPrice = x.c; k.openPrice = x.o; k.highPrice = x.h; k.lowPrice = x.l; k.volume = x.v; k.quoteVolume = x.q; k.priceChange = String(+x.c - +x.o); k.priceChangePercent = (+x.o ? (+x.c / +x.o - 1) * 100 : 0).toFixed(3); } };
  ws.onclose = ws.onerror = () => { if (ws === sock) sock = null; };
}
const startStream = () => { openStream(); setInterval(() => { const now = Date.now();   // reconnects by itself: when the timeframe changes, when the line drops, when it goes quiet
  if (sock && (sockTf !== CTF || sockSym !== SYM || (sock.readyState === 1 && now - Math.max(sockAt, sockT0) > 15000) || (sock.readyState === 0 && now - sockT0 > 10000))) { const w = sock; sock = null; try { w.close(); } catch (e) {} }
  if (!sock && now - sockT0 > 2000) openStream();
  const want = fxWant(); if (fxSock && (!want || (fxSock.readyState === 1 && now - Math.max(fxAt, fxT0) > 15000) || (fxSock.readyState === 0 && now - fxT0 > 10000))) { const w = fxSock; fxSock = null; try { w.close(); } catch (e) {} }
  if (want && !fxSock && now - fxT0 > 2000) fxOpenSock(); }, 1000); };

function drawChart(X, res, allow) {
  const s = x => Math.floor(x.t / 1000);
  candles.setData(X.map(x => ({ time: s(x), open: x.o, high: x.h, low: x.l, close: x.c })));
  const ema = n => { const k = 2 / (n + 1); let p = null; return X.map(x => ({ time: s(x), value: p = p == null ? x.c : x.c * k + p * (1 - k) })); };
  const E24 = ema(24), E39 = ema(39); e24.setData(E24); e39.setData(E39); lastEma = [E24.at(-1).value, E39.at(-1).value];
  if (forming && (forming.tf !== CTF || forming.t <= X[X.length - 1].t)) forming = null;   // keep the live candle across redraws, so it never blinks out
  kS.setData(X.map(x => x.k == null ? { time: s(x) } : { time: s(x), value: x.k }));
  dS.setData(X.map(x => x.d == null ? { time: s(x) } : { time: s(x), value: x.d }));
  const mk = [];
  for (const x of X) {
    if (x.top) mk.push({ time: s(x), position: 'aboveBar', color: '#f6465d', shape: 'arrowDown', size: 0.5 });
    if (x.bot) mk.push({ time: s(x), position: 'belowBar', color: '#0ecb81', shape: 'arrowUp', size: 0.5 });
  }
  snsMarks = [];
  { const sns = bot && bot.raw && bot.raw.allow, ms = TFMS[CTF];   // weekly SNS arrow on the candle that holds Monday 01:00 UTC (the third SNS candle)
    if (sns) for (const x of X) { const dt = new Date(x.t), mon = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7))), m1 = mon.getTime() + 3600e3;
      if (!(x.t <= m1 && m1 < x.t + ms)) continue;
      const a = sns[mon.toISOString().slice(0, 10)]; if (!a) continue;
      const up = a.dir === 'up', both = a.size === 2;   // up arrow: market up this week; green = long+short, red = long only. Down arrow: red = long+short, green = short only
      snsMarks.push({ t: x.t, up, color: up === both ? '#0ecb81' : '#f6465d', text: both ? 'SNS LONG+SHORT' : up ? 'SNS LONG' : 'SNS SHORT' }); } }
  botTr = res.trades.concat(res.pos ? [res.pos] : []);   // drawn quietly on the overlay; the numbers show when you point at the trade
  mk.sort((a, b) => a.time - b.time); lastMk = mk; markers.setMarkers(amsOn() ? mk : []);
  if (stopLine) { candles.removePriceLine(stopLine); stopLine = null; }
  if (res.pos) stopLine = candles.createPriceLine({ price: res.pos.sl, color: '#f6465d', lineStyle: 0, lineWidth: 1, axisLabelVisible: true, title: 'стоп' });
  ovX = X; if (forming) candles.update({ time: forming.t / 1000, open: forming.o, high: forming.h, low: forming.l, close: forming.c });
  setLines(); drawOv(); hud(null);
  if (firstDraw) { fitRecent(); setTimeout(fitRecent, 300); setTimeout(fitRecent, 1500); setTimeout(fitRecent, 4000); firstDraw = false; }
}

// ---------- settings ----------
const store = { get(k, d) { try { const v = localStorage.getItem('ams_' + k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ams_' + k, v); } catch (e) {} } };
const SET = { mode: store.get('mode', 'normal'), step: store.get('step', 'auto'), bal: store.get('bal', ''), varchev: store.get('varchev', 'off') };
$('mode').value = SET.mode; $('stepSel').value = SET.step; $('balIn').value = SET.bal; $('varchev').value = SET.varchev;
CFG.safe = SET.mode === 'safe'; CFG.varchev = SET.varchev === 'on';
const onSet = () => { SET.mode = $('mode').value; SET.step = $('stepSel').value; SET.bal = $('balIn').value.trim(); SET.varchev = $('varchev').value;
  store.set('mode', SET.mode); store.set('step', SET.step); store.set('bal', SET.bal); store.set('varchev', SET.varchev);
  const modeChanged = CFG.safe !== (SET.mode === 'safe') || CFG.varchev !== (SET.varchev === 'on'); CFG.safe = SET.mode === 'safe'; CFG.varchev = SET.varchev === 'on';
  if (bot && modeChanged) { bot.raw && recompute(); } else if (bot) renderBot(); };
for (const id of ['mode', 'stepSel', 'varchev']) $(id).addEventListener('change', onSet);
$('balIn').addEventListener('input', onSet);
// the field takes either the account itself (e.g. 196 500) or the result of this attempt (e.g. -3 500)
const acctPnl = () => { const v = parseFloat(String(SET.bal).replace(/\s/g, '').replace(',', '.')); return !isFinite(v) ? NaN : Math.abs(v) > 60000 ? v - 200000 : v; };
function myStep() {   // which step your next trade is on
  if (SET.step !== 'auto') return +SET.step;
  const b = acctPnl(); if (CFG.safe && isFinite(b) && b < 0) return 0;
  return bot ? bot.res.step : 0;
}

// ---------- state ----------
const QS = { ctx: [], bot: [] };
let bot = null, mark = null, prevMark = null, factors = [], rulesOk = null;
const FS = { ict: [], of: [], opt: [], macro: [], quant: [] };   // for/against signals per layer of the iceberg
const VS = {};   // the same layers for the chosen contract when it is not BTC: shown in the tabs, never counted in the bot's verdict
const setLayer = (k, list) => { FS[k] = list; factors = Object.values(FS).flat(); renderFactors(); };

// ---------- chart timeframe: 1h / 4h / 1D. The bot, its trades and SNS stay on 4h; on 1h and 1D the chart shows your indicators on those candles ----------
const TFMS = { '1m': 60e3, '3m': 180e3, '5m': 300e3, '15m': 900e3, '30m': 1800e3, '1h': 3600e3, '2h': 7200e3, '4h': 4 * 3600e3, '6h': 6 * 3600e3, '8h': 8 * 3600e3, '12h': 12 * 3600e3, '1d': 864e5, '3d': 3 * 864e5, '1w': 7 * 864e5, '1M': 30 * 864e5 };   // every Binance interval; the month's length is only used for timing the refresh
let CTF = (() => { try { const v = localStorage.getItem('ams_ctf'); return TFMS[v] ? v : '4h'; } catch { return '4h'; } })(), ALT = null;
const altOk = () => !!ALT && ALT.tf === CTF && ALT.sym === SYM, needAlt = () => !isBTC() || CTF !== '4h';
async function loadAlt() {
  const tf = CTF, sym = SYM, B = await klinesN(sym, tf, tf === '1h' ? 1500 : 1000), now = Date.now();
  if (tf === CTF && sym === SYM) ALT = { tf, sym, bars: indicators(B.filter(b => (b.closeT || b.t + TFMS[tf]) < now)) };   // closed candles only, like the 4h chart
}
function drawCurrent() {
  if (isBTC() && CTF === '4h') { if (bot && bot.res) drawChart(bot.res.bars, bot.res, bot.raw.allow); }
  else if (altOk()) drawChart(ALT.bars, { trades: [], pos: null }, null);
}
async function setCTF(tf) {
  CTF = tf; try { localStorage.setItem('ams_ctf', tf); } catch {} symLabels();
  document.querySelectorAll('.tf[data-ctf]').forEach(b => { b.classList.toggle('on', b.dataset.ctf === tf); b.setAttribute('aria-pressed', b.dataset.ctf === tf); });
  userMoved = false; firstDraw = true; forming = null;
  const fx = api('fapi', `/fapi/v1/klines?symbol=${SYM}&interval=${tf}&limit=1`).catch(() => null);   // the live candle, fetched alongside, so the new chart is drawn with it
  if (needAlt() && !altOk()) { try { await loadAlt(); } catch (e) { return; } }
  const x = (await fx || [])[0]; if (tf !== CTF) return;
  if (x) forming = { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], rc: +x[4], tf };
  drawCurrent(); tickLive();
}
document.querySelectorAll('.tf[data-ctf]').forEach(b => { b.classList.toggle('on', b.dataset.ctf === CTF); b.setAttribute('aria-pressed', b.dataset.ctf === CTF); b.addEventListener('click', () => setCTF(b.dataset.ctf)); });
async function loadBot() {
  const [B, H, E] = await Promise.all([klinesN('BTCUSDT', '4h', 3000), klinesN('BTCUSDT', '1h', 10000), klinesN('ETHUSDT', '4h', 400).catch(() => [])]);
  bot = Object.assign(bot || {}, { raw: { B, H, E, allow: snsFromHourly(H) } });
  recompute();
}
function recompute() {
  const { B, allow } = bot.raw, res = run(B, allow, B[B.length - 1].t - 400 * 864e5);
  const ct = res.last.t + 4 * 3600e3, cd = new Date(ct), dow = (cd.getUTCDay() + 6) % 7;
  const wk = new Date(ct - dow * 864e5).toISOString().slice(0, 10);
  let zone = null, n = 0, kIn = false, dIn = false, ext = null;
  for (let i = res.bars.length - 1; i >= 0; i--) {
    const x = res.bars[i], inTop = x.k > 77 || x.d > 77, inBot = x.k < 25 || x.d < 25;
    if (!inTop && !inBot) break;
    zone = inTop ? 'top' : 'bot'; n += (zone === 'top' ? x.top : x.bot) ? 1 : 0; ext = ext == null ? (inTop ? x.h : x.l) : inTop ? Math.max(ext, x.h) : Math.min(ext, x.l);
    kIn ||= zone === 'top' ? x.k > 77 : x.k < 25; dIn ||= zone === 'top' ? x.d > 77 : x.d < 25;
  }
  Object.assign(bot, { res, allow: allow[wk], wk, zone, arrows: n, kIn, dIn, ext, lastClose: ct });
  ict = computeICT(res.bars, bot.raw.E || []); ict.c = res.last.c; renderICT();
  window.dispatchEvent(new CustomEvent('amsbot'));
  drawCurrent();
  renderBot();
  renderSns();
}
// ---------- SNS card: the three 1h candles of this week + last weeks ----------
const bgT = (t, o) => new Date(t).toLocaleString('bg-BG', Object.assign({ timeZone: 'Europe/Sofia' }, o));
const snsTxt = s => !s ? 'няма данни' : s.size === 2 ? 'ЛОНГ и ШОРТ' : SIDE[[...s][0]];
function renderSns() {
  const { H, allow } = bot.raw, by = new Map(H.map(x => [x.t, x]));
  const now = Date.now(), d = new Date(now), dow = (d.getUTCDay() + 6) % 7;
  const mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dow * 864e5;   // Monday 00:00 UTC this week
  const wk = new Date(mon).toISOString().slice(0, 10), ts = [mon - 2 * 3600e3, mon - 3600e3, mon + 3600e3];
  const cs = ts.map(t => by.get(t)), cur = allow[wk];
  const box = (c, t, i) => { const up = c && c.c >= c.o, ch = c ? (c.c / c.o - 1) * 100 : 0;
    return `<div class="sc ${c ? (up ? 'u' : 'd') : ''}"><b>${bgT(t, { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</b><i></i>`
      + `<span>${c ? (up ? 'зелена ' : 'червена ') + (ch >= 0 ? '+' : '') + fmt(ch, 2) + '%' : 'още не е затворена'}</span>${i ? '' : '<em>само за сведение</em>'}</div>`; };
  let why;
  if (!cur) why = 'Свещите за тази седмица още не са затворени. Ботът не влиза, докато SNS не е ясен.';
  else if (cur.size === 2) why = 'Последните две свещи са с еднакъв цвят, затова тази седмица са позволени и лонг, и шорт.';
  else why = `Последната свещ е ${cs[2].c >= cs[2].o ? 'зелена' : 'червена'} и е различна от предишната, затова тази седмица е позволен само <b>${snsTxt(cur)}</b>.`;
  const hist = Object.keys(allow).sort().reverse().filter(k => k !== wk).slice(0, 8)
    .map(k => `<span class="chip">${k.slice(8, 10)}.${k.slice(5, 7)} · ${snsTxt(allow[k])}</span>`).join('');
  $('sns').innerHTML = `<div class="snsnow">Тази седмица: <b class="${cur && cur.size === 1 ? ([...cur][0] === 'long' ? 'L' : 'S') : ''}">${snsTxt(cur)}</b></div>`
    + `<div class="scs">${cs.map((c, i) => box(c, ts[i], i)).join('')}</div><p class="note">${why} Решават последните две свещи; ако ботът иска сделка в забранената посока, я пропуска.</p>`
    + `<div class="chips"><span class="sub">Предишни седмици:</span>${hist}</div>`;
}

// the bot as a funnel (idea from the memecoin bot video): every signal of the last 400 days and the rule that let it through or stopped it
const STAGE = r => /SNS|прозореца|4 часа|в сделка/.test(r) ? 'filter' : /буря|стопа|пауза/.test(r) ? 'analyst' : 'other';
function renderFunnel(res) {
  const el = $('funnel'); if (!el) return;
  const byEntry = new Map(res.trades.map(t => [t.entryT, t])), sigs = [];
  for (const x of res.bars) if (x.signal && x.signal.skipped !== 'преди началото') sigs.push({ t: x.t + 4 * 3600e3, side: x.signal.sig, why: x.signal.skipped, tr: x.signal.skipped ? null : byEntry.get(x.t + 4 * 3600e3) || (res.pos && res.pos.entryT === x.t + 4 * 3600e3 ? res.pos : null) });
  const n = sigs.length, fil = sigs.filter(s => s.why && STAGE(s.why) === 'filter'), ana = sigs.filter(s => s.why && STAGE(s.why) === 'analyst'), ent = sigs.filter(s => !s.why);
  const closed = ent.filter(s => s.tr && s.tr.exitT), sl = closed.filter(s => s.tr.why === 'SL'), win = closed.filter(s => s.tr.pnl > 0), pnl = closed.reduce((a, s) => a + s.tr.pnl, 0);
  const cnt = (a, re) => a.filter(s => re.test(s.why)).length;
  const rows = [
    ['Скаут', 'линиите излязоха от зона: и двете вътре, 2+ стрелки, стрелките спряха', n, ''],
    ['Филтър', 'твърди правила', n - fil.length, `спря ${fil.length}: прозорец ${cnt(fil, /прозореца/)}, SNS ${cnt(fil, /SNS/)}, 4 часа ${cnt(fil, /4 часа/)}, вече в сделка ${cnt(fil, /в сделка/)}`],
    ['Анализатор', 'риск проверки', n - fil.length - ana.length, `спря ${ana.length}: буря ${cnt(ana, /буря/)}, 2 стопа за седмицата ${cnt(ana, /стопа/)}, пауза ${cnt(ana, /пауза/)}`],
    ['Снайпер', 'влезе в сделка', ent.length, `${closed.length} затворени · ${win.length} на печалба · ${pnl >= 0 ? '+' : ''}${fmt(pnl)} $`],
    ['Пазач', 'стоп лос', sl.length, `${sl.length} от ${closed.length} затворени са на стоп`]];
  const mx = Math.max(1, n);
  const log = sigs.slice(-14).reverse().map(s => {
    const st = !s.why ? (s.tr && s.tr.exitT ? `<b class="${s.tr.pnl > 0 ? 'L' : 'S'}">${s.tr.why === 'SL' ? 'Пазач: стоп' : s.tr.why === 'exit' ? 'изход по сигнал' : 'петък'} ${s.tr.pnl > 0 ? '+' : ''}${fmt(s.tr.pnl)} $</b>` : '<b class="L">Снайпер: в сделка сега</b>')
      : `<span class="M">${STAGE(s.why) === 'filter' ? 'Филтър' : 'Анализатор'} спря:</span> ${esc(s.why)}`;
    return `<div class="ev ${s.why ? 'pull' : 'rej'}"><span class="t">${bg(s.t).slice(0, 5)}</span><b class="${s.side === 'short' ? 'S' : 'L'}">${SIDE[s.side]}</b><span>${st}</span></div>`;
  }).join('');
  el.innerHTML = `<div class="fun">${rows.map(([a, b, v, d]) => `<div class="fr"><div class="fb"><i style="width:${Math.max(2, v / mx * 100)}%"></i><span><b>${a}</b> ${esc(b)}</span><em>${v}</em></div>${d ? `<small>${esc(d)}</small>` : ''}</div>`).join('')}</div>`
    + `<h3 class="sub3">Дневник на сигналите</h3><div class="evlog">${log || '<p class="note">Няма сигнали за периода.</p>'}</div>`;
}
function renderBot() {
  const { res, zone, arrows, kIn, dIn, allow } = bot, L1 = res.last, p = res.pos;
  const cand = p ? p.side : zone === 'top' ? 'short' : zone === 'bot' ? 'long' : null;
  bot.cand = cand;
  const now = new Date(), dow = (now.getUTCDay() + 6) % 7, hr = now.getUTCHours();
  const inWin = (dow < 4 || (dow === 4 && hr < CFG.friHour)) && !(dow === 0 && hr < CFG.monHour);
  const lastTr = res.trades[res.trades.length - 1], pause = lastTr && Date.now() - lastTr.exitT <= 4 * 3600e3;
  const slw = res.trades.filter(t => t.why === 'SL' && t.exitT >= Date.parse(bot.wk)).length;
  const dirs = allow ? [...allow].map(x => SIDE[x]).join(' и ') : 'няма данни';
  const rules = [
    [!!zone || !!p, zone ? `Линиите са в ${zone === 'top' ? 'горната' : 'долната'} зона` : p ? 'В позиция' : 'Линиите са между зоните'],
    [(kIn && dIn) || !!p, 'И двете линии са влизали в зоната'],
    [arrows >= 2 || !!p, `Поне 2 стрелки в зоната (${arrows})`],
    [!cand || !!(allow && allow.has(cand)), `SNS тази седмица: ${dirs}`],
    [inWin, `Прозорец ${winText()}`],
    [!pause, '4 часа от последното затваряне'],
    [L1.pct <= CFG.volCap, `Без буря (волатилност ${fmt(L1.pct * 100)}/100)`],
    [slw < CFG.maxSlWeek, `Стопове тази седмица: ${slw} от 2`],
  ];
  if (CFG.varchev) {   // Varchev: always shown when it is on; it is checked once the lines are in a zone
    if (p) rules.push([true, 'Потвърждение по Варчев: включено (вече си в позиция)']);
    else if (!cand) rules.push([true, 'Потвърждение по Варчев: чака зона', 'wait', 'Включено е от „Настройки на бота“. Още няма какво да се провери: гледа се чак когато двете линии влязат в зона. Тогава търси поне едно от трите: CCI се връща през ±100, обратна свещ или избит сноп от стопове.']);
    else { const X = res.bars, N = X.length, swept = X.slice(-6).some(x => cand === 'short' ? x.swH : x.swL), ok = varchevConf(X, N - 1, cand, swept), c = X[N - 1].conf || {};
      rules.push([ok, ok ? `Потвърждение по Варчев: ${[c.cci && 'CCI', c.candle && 'обратна свещ', c.snop && 'избит сноп'].filter(Boolean).join(', ')}` : 'Потвърждение по Варчев: още няма (CCI, свещ или сноп)']); }
  }
  if (CFG.safe) rules.push([!(res.pauseUntil > Date.now()), res.pauseUntil > Date.now() ? `Защитна пауза до ${bg(res.pauseUntil)}` : 'Защитен режим: без пауза']);
  rulesOk = rules.map(r => r[0]);
  $('rules').innerHTML = rules.map(([ok, t, w, why]) => `<div class="rule ${w || (ok ? 'ok' : 'no')}"${why ? ` title="${esc(why)}"` : ''}><i${w ? ' aria-label="чака"' : ''}>${w ? '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.4V6l1.8 1.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' : ok ? '✓' : '✗'}</i><span>${esc(t)}${why ? `<small>${esc(why)}</small>` : ''}</span></div>`).join('');

  let head, cls, why;
  if (p) {
    head = `В позиция: ${SIDE[p.side]}`; cls = p.side === 'short' ? 'S' : 'L';
    why = `Излиза, когато двете линии влязат в ${p.side === 'short' ? 'долната' : 'горната'} зона, на стопа, или в петък в 23:00.`;
  } else if (L1.signal && !L1.signal.skipped) {
    head = `Влизай ${SIDE[L1.signal.sig]} сега`; cls = L1.signal.sig === 'short' ? 'S' : 'L'; why = 'Сигналът е на последната затворена 4h свещ.';
  } else if (zone) {
    head = `Чакаме ${SIDE[cand]}`; cls = 'W';
    why = `Линиите са в ${zone === 'top' ? 'горната' : 'долната'} зона: червена <b>${fmt(L1.k, 1)}</b>, синя <b>${fmt(L1.d, 1)}</b>. Влизаме, когато излязат и двете и стрелките спрат.`;
  } else {
    head = 'Няма сигнал'; cls = '';
    why = `Линиите са между зоните (червена <b>${fmt(L1.k, 1)}</b>, синя <b>${fmt(L1.d, 1)}</b>).`;
  }
  if (L1.signal && L1.signal.skipped && !p) why += ` Последната свещ даде сигнал за ${SIDE[L1.signal.sig]}, но ботът го пропусна: ${esc(L1.signal.skipped)}.`;
  if (cand && !p && rules.some(r => !r[0])) why += ` Спира го: ${rules.filter(r => !r[0]).map(r => esc(r[1].toLowerCase())).join('; ')}.`;
  $('state').className = 'state ' + cls; $('state').textContent = head; $('statewhy').innerHTML = why;
  const st = myStep(), ext = bot.ext, sideNow = zone === 'top' ? 'short' : 'long';
  const sd = ext == null ? 0 : Math.min(Math.max((sideNow === 'short' ? ext - L1.c : L1.c - ext) + CFG.structBuf * L1.atr, 0.5 * L1.atr), 4 * L1.atr);
  const dist = Math.max(CFG.atrMult * L1.atr, sd), byExt = sd > CFG.atrMult * L1.atr;
  botStop = p ? null : zone ? { p: sideNow === 'short' ? L1.c + dist : L1.c - dist, t: 'стоп ако влезем сега' } : null;
  stopAdv = p ? stopAdvice(p.side, p.entry, p.sl, L1.atr) : botStop ? stopAdvice(sideNow, L1.c, botStop.p, L1.atr) : null; setLines(); drawOv();
  if (!p) why += ` Следващата ти сделка: стъпка ${st + 1}, риск <b>${fmt(CFG.risk[st])} $</b>, стоп ≈ <b>${fmt(dist)}</b> пункта ${zone ? (byExt ? `(зад ${sideNow === 'short' ? 'върха' : 'дъното'} на зоната ${fmt(ext)} + 0,75 ATR)` : `(1,75 ATR, защото е по-далеч от ${sideNow === 'short' ? 'върха' : 'дъното'} на зоната)`) : '(поне 1,75 ATR; точният се смята, когато линиите влязат в зона)'}, лот ≈ <b>${fmt(CFG.risk[st] / dist, 2)} BTC</b>.`;
  if (stopAdv) { const o = stopAdv.hit[0], r = CFG.risk[p ? p.step : st];
    why += ` <span class="adv">Съвет за стопа: на ${fmt(o.p)} има ${esc(o.what)}, точно до стопа. Пазарът често мете такива места. Стоп на <b>${fmt(stopAdv.sl)}</b> (зад тях + 0,5 ATR) дава лот ≈ <b>${fmt(r / stopAdv.d, 2)} BTC</b> за същия риск. Това е съвет, още не е тестван в историята.</span>`; }
  $('statewhy').innerHTML = why;
  $('score').textContent = `${rulesOk.filter(Boolean).length}/${rulesOk.length}`;
  renderAcct(); renderPos(); drawDial();
  if (isBTC()) { $('volh').textContent = `${fmt(L1.pct * 100)} / 100${L1.pct > CFG.volCap ? ' · буря' : ''}`; $('volh').style.color = L1.pct > CFG.volCap ? 'var(--acc)' : ''; }
  renderFunnel(res);
  // taken trades plus the signals the rules skipped in the last 14 days (grey), so a missing trade has a reason next to it
  const shortWhy = w => /прозорец/.test(w) ? 'пропусна: извън часовете' : /SNS/.test(w) ? 'пропусна: SNS забранява' : /буря/.test(w) ? 'пропусна: буря (волатилност)' : /Варчев/.test(w) ? 'пропусна: няма потвърждение по Варчев' : 'пропусна: ' + w;
  const rows = res.trades.slice(-8).map(t => ({ t: t.entryT, h: `<tr><td class="${t.side === 'short' ? 'S' : 'L'}">${SIDE[t.side]}</td><td class="M">${bg(t.entryT)}</td><td class="M">${t.why === 'SL' ? 'стоп' : t.why === 'exit' ? 'сигнал' : 'петък'}</td><td class="r ${t.pnl > 0 ? 'L' : 'S'}">${t.pnl > 0 ? '+' : ''}${fmt(t.pnl)} $</td></tr>` }));
  for (const x of res.bars) if (x.signal && x.signal.skipped && x.signal.skipped !== 'преди началото' && x.t >= Date.now() - 14 * 864e5)
    rows.push({ t: x.t + 4 * 3600e3, h: `<tr class="skip" title="${esc(x.signal.skipped)}"><td>${SIDE[x.signal.sig]}</td><td class="M">${bg(x.t + 4 * 3600e3)}</td><td class="M" colspan="2">${esc(shortWhy(x.signal.skipped))}</td></tr>` });
  $('trades').innerHTML = rows.sort((p, q) => q.t - p.t).slice(0, 12).map(r => r.h).join('');
}

function renderAcct() {
  const b = acctPnl(), el = $('acct');
  $('modenote').textContent = CFG.safe ? 'Защитен режим: стъпката се качва само когато опитът не е на минус, и след 2 стопа поред ботът почива 7 дни. Тест 2020–2026: 7 минати, 0 провалени; 2016–2026: 7 минати, 1 провален. По-бавно от нормалния, но по-спокойно.'
    : 'Нормален режим: правилата на BOT 2 с новия стоп. Тест 2020–2026: 8 минати, 0 провалени; 2016–2026: 11 минати, 1 провален (със стария стоп: 10 минати, 2 провалени).';
  if (!isFinite(b)) { el.hidden = true; return; }
  const pos = clamp((b + CFG.maxLoss) / (CFG.maxLoss + CFG.target), 0, 1) * 100;
  el.hidden = false;
  el.innerHTML = `<span class="S">${fmt(CFG.maxLoss + b)} $ до провал</span><div class="track"><b style="left:calc(${pos}% - 1px)"></b></div><span class="L">${fmt(CFG.target - b)} $ до цел</span>`
    + `<p class="note" style="grid-column:1/-1;margin:0">Акаунт ${fmt(200000 + b)} $ · опитът е ${b >= 0 ? '+' : ''}${fmt(b)} $ · провал при 180 000, цел 220 000.</p>`;
}

function renderPos() {
  const p = bot && bot.res.pos, el = $('pos');
  if (!p) { el.hidden = true; return; }
  const live = (isBTC() && mark) || bot.res.last.c, pts = p.side === 'short' ? p.entry - live : live - p.entry, usd = pts * p.units;
  el.hidden = false;
  el.innerHTML = [['Вход', `${fmt(p.entry)} · ${bg(p.entryT)}`], ['Стоп', `${fmt(p.sl)} (${fmt(p.dist)} п.)`], ['Лот', `${fmt(p.units, 2)} BTC`], ['Сега', `<span class="${usd >= 0 ? 'L' : 'S'}">${usd >= 0 ? '+' : ''}${fmt(usd)} $</span>`]]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
}

// verdict dial: outer ring = the 8 rules, inner arc = market balance for the candidate direction
function drawDial() {
  if (!rulesOk) return;
  const C = 92, R1 = 84, R2 = 66, gap = 4, seg = 360 / rulesOk.length;
  const pt = (r, a) => [C + r * Math.sin(a * Math.PI / 180), C - r * Math.cos(a * Math.PI / 180)];
  const arc = (r, a0, a1) => { const [x0, y0] = pt(r, a0), [x1, y1] = pt(r, a1); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  let out = rulesOk.map((ok, i) => `<path d="${arc(R1, i * seg + gap / 2, (i + 1) * seg - gap / 2)}" stroke="${ok ? '#0ecb81' : '#3a2226'}" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('');
  out += `<circle cx="${C}" cy="${C}" r="${R2}" fill="none" stroke="#1b1d21" stroke-width="5"/>`;
  const cand = bot.cand, l = factors.filter(f => f.f === 'long').length, s = factors.filter(f => f.f === 'short').length;
  if (cand && l + s) {
    const forN = cand === 'long' ? l : s, agN = cand === 'long' ? s : l, bal = (forN - agN) / (l + s), deg = Math.max(6, Math.abs(bal) * 180);
    const col = bal >= 0 ? '#0ecb81' : '#f6465d';
    out += `<g class="sweep"><path d="${bal >= 0 ? arc(R2, 0, deg) : arc(R2, 360 - deg, 359.9)}" stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;
  }
  out += `<path d="M${C} ${C - R1 - 7}v10" stroke="var(--acc)" stroke-width="2" stroke-linecap="round"/>`;
  $('dial').innerHTML = out;
}

// ---------- market context ----------
function factorHTML(f, cand) {
  const c = f.f === 'long' ? 'L' : f.f === 'short' ? 'S' : 'N', tag = f.f === 'long' ? 'ЛОНГ' : f.f === 'short' ? 'ШОРТ' : 'неутр.';
  const st = clamp(f.s || 0), w = Math.abs(st) * 50, side = st >= 0 ? `left:50%;width:${w}%;background:var(--up)` : `right:50%;width:${w}%;background:var(--dn)`;
  const vs = cand && (f.f === 'long' || f.f === 'short') ? (f.f === cand ? ' · с теб' : ' · срещу теб') : '';
  return `<div class="f"><div class="n">${esc(f.n)}<span class="tag ${c}">${tag}${vs}</span></div><div class="v">${esc(f.v)}</div><div class="bar"><div style="${side}"></div></div><div class="w">${esc(f.w)}</div></div>`;
}
function renderFactors() {
  const other = !isBTC(), cand = other ? null : bot && bot.cand, mine = other ? Object.values(VS).flat() : factors;   // on another contract the panel counts only that contract's own levels: the bot is bitcoin's
  const l = mine.filter(f => f.f === 'long').length, s = mine.filter(f => f.f === 'short').length, tot = Math.max(1, l + s);
  $('nL').textContent = `${l} лонг`; $('nS').textContent = `${s} шорт`;
  { const sv = $('sidehead'); if (sv && !other) sv.innerHTML = ''; if (sv && other) sv.innerHTML = `<b>${esc(symName())}</b><span>${esc(symSrc())}</span><p>Ботът и стратегията AMS са само за биткойн, затова тук няма сигнал от бота.</p><p>${isFx() ? 'Долу са нивата на този инструмент по ICT.' : OPTU && OPTU.has(SYM) ? 'Долу са нивата на този инструмент по ICT, Orderflow и Опции.' : 'Долу са нивата на този инструмент по ICT и Orderflow.'}</p>`; }
  $('track').innerHTML = `<div style="left:0;width:${100 * l / tot}%;background:var(--up);color:var(--up)"></div><div style="right:0;width:${100 * s / tot}%;background:var(--dn);color:var(--dn)"></div>`;
  $('candtxt').textContent = (other ? 'Нивата на този инструмент: ' : 'Всички нива заедно: ') + `${l} за лонг, ${s} за шорт` + (cand ? ` · за ${SIDE[cand]} на бота: ${cand === 'long' ? l : s} за, ${cand === 'long' ? s : l} против` : '') + '.';
  for (const k of Object.keys(FS)) {
    const el = $('f-' + k); if (!el) continue; const own = !isBTC() && VS[k], list = own || FS[k];
    if (list.length) el.innerHTML = list.map(f => factorHTML(f, own ? null : cand)).join(''); else if (own) el.innerHTML = '<p class="note">За този инструмент Binance не дава тези данни.</p>';
    const lk = list.filter(f => f.f === 'long').length, sk = list.filter(f => f.f === 'short').length;
    $('cnt-' + k).innerHTML = list.length ? `<b class="L">${lk}</b>·<b class="S">${sk}</b>` : '';
  }
  drawDial();
}

function ols(y, X) {   // least squares y ~ 1 + X, returns residuals
  const k = X[0].length + 1, A = y.map((_, i) => [1, ...X[i]]);
  const M = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => A.reduce((s, r) => s + r[a] * r[b], 0)));
  const v = Array.from({ length: k }, (_, a) => A.reduce((s, r, i) => s + r[a] * y[i], 0));
  for (let i = 0; i < k; i++) { let p = i; for (let j = i + 1; j < k; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; [v[i], v[p]] = [v[p], v[i]];
    for (let j = 0; j < k; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let c = i; c < k; c++) M[j][c] -= f * M[i][c]; v[j] -= f * v[i]; } }
  const b = v.map((x, i) => x / M[i][i]); return A.map((r, i) => y[i] - r.reduce((s, x, j) => s + x * b[j], 0));
}

function ofFactors(S, prem, t24, oiH, lsA, lsT, tk, depth) {   // who is pressing in this contract: funding, open interest, long/short, takers, the book
  const F = [], base = S.replace(/USD[TC1]?$/, '');
  const fr = +prem.lastFundingRate * 100, pCh = +t24.priceChangePercent; let oiNow = null, oiCh = null;
  F.push({ n: 'Funding', v: pct(fr, 4) + ' / 8ч', f: fr > 0.03 ? 'short' : fr < -0.01 ? 'long' : 'n', s: -fr / 0.05,
    w: fr > 0.03 ? 'лонговете плащат много: тълпата е в лонг' : fr < -0.01 ? 'шортовете плащат: тълпата е в шорт' : 'нормално ниво, тълпата не е претоварена' });
  // the change is in contracts (BTC), not in dollars: in dollars a 20% price drop looked like 20% of the positions closing
  if (oiH && oiH.length) { oiNow = +oiH[oiH.length - 1].sumOpenInterestValue; oiCh = (+oiH[oiH.length - 1].sumOpenInterest / +oiH[0].sumOpenInterest - 1) * 100;
  const oiF = oiCh > 2 && pCh < -1 ? 'long' : oiCh > 2 && pCh > 1 ? 'short' : 'n';
  F.push({ n: 'Отворени позиции за 24ч', v: pct(oiCh, 1), f: oiF, s: oiF === 'long' ? 0.6 : oiF === 'short' ? -0.6 : 0,
    w: oiF === 'long' ? 'цената пада, а шортовете се трупат: гориво за отскок нагоре' : oiF === 'short' ? 'цената расте, а лонговете се трупат: гориво за срив' : oiCh < -2 ? 'позициите се затварят: движението губи сила' : `без силна промяна (цената ${pct(pCh, 1)})` });
  }
  if (lsA && lsA[0]) {const lsa = +lsA[0].longShortRatio;
  F.push({ n: 'Лонг/шорт сметки', v: fmt(lsa, 2), f: lsa > 2 ? 'short' : lsa < 0.9 ? 'long' : 'n', s: -(lsa - 1.4) / 1.2,
    w: `${fmt(+lsA[0].longAccount * 100)}% от сметките са в лонг` + (lsa > 2 ? '; тълпата е претоварена в лонг' : lsa < 0.9 ? '; тълпата е в шорт' : '') }); }
  if (lsT && lsT[0]) { const lst = +lsT[0].longShortRatio;
  F.push({ n: 'Големите играчи', v: fmt(lst, 2), f: lst > 1.3 ? 'long' : lst < 0.8 ? 'short' : 'n', s: (lst - 1) / 0.8, w: 'лонг/шорт позициите на топ трейдърите в Binance; тях следваме' }); }
  if (tk && tk.length) { const tkr = +tk[tk.length - 1].buySellRatio;
  F.push({ n: 'Агресивни купувачи/продавачи', v: fmt(tkr, 2), f: tkr > 1.1 ? 'long' : tkr < 0.9 ? 'short' : 'n', s: (tkr - 1) / 0.2, w: tkr > 1.1 ? 'пазарните покупки водят последните 4 часа' : tkr < 0.9 ? 'пазарните продажби водят последните 4 часа' : 'равенство през последните 4 часа' }); }
  if (depth && depth.bids && depth.bids.length && depth.asks.length) { const mid = (+depth.bids[0][0] + +depth.asks[0][0]) / 2, band = mid * 0.005;
  const bidV = depth.bids.filter(x => +x[0] >= mid - band).reduce((s, x) => s + +x[1], 0), askV = depth.asks.filter(x => +x[0] <= mid + band).reduce((s, x) => s + +x[1], 0), imb = bidV / (askV || 1);
  F.push({ n: 'Книга с поръчки ±0,5%', v: `${fmt(bidV)} / ${fmt(askV)} ${base}`, f: imb > 1.3 ? 'long' : imb < 0.77 ? 'short' : 'n', s: Math.log(imb) / 0.6, w: imb > 1.3 ? 'повече купувачи чакат под цената' : imb < 0.77 ? 'повече продавачи чакат над цената' : 'балансирана' }); }
  return { F, fr, pCh, oiNow, oiCh };
}
async function loadContext() {
  const S = 'BTCUSDT';
  const [prem, t24, oiH, lsA, lsT, tk, depth, dB, dE, dS] = await Promise.all([
    api('fapi', `/fapi/v1/premiumIndex?symbol=${S}`), api('fapi', `/fapi/v1/ticker/24hr?symbol=${S}`),
    api('fapi', `/futures/data/openInterestHist?symbol=${S}&period=4h&limit=7`), api('fapi', `/futures/data/globalLongShortAccountRatio?symbol=${S}&period=4h&limit=1`),
    api('fapi', `/futures/data/topLongShortPositionRatio?symbol=${S}&period=4h&limit=1`), api('fapi', `/futures/data/takerlongshortRatio?symbol=${S}&period=4h&limit=2`),
    api('fapi', `/fapi/v1/depth?symbol=${S}&limit=1000`),
    api('fapi', '/fapi/v1/klines?symbol=BTCUSDT&interval=1d&limit=121'), api('fapi', '/fapi/v1/klines?symbol=ETHUSDT&interval=1d&limit=121'), api('fapi', '/fapi/v1/klines?symbol=SOLUSDT&interval=1d&limit=121')]);
  const { F, fr, pCh, oiNow, oiCh } = ofFactors(S, prem, t24, oiH, lsA, lsT, tk, depth);
  bot && (bot.nextFunding = prem.nextFundingTime);
  if (isBTC()) { $('fund').textContent = pct(fr, 4); $('chg').textContent = pct(pCh); $('chg').style.color = pCh >= 0 ? 'var(--up)' : 'var(--dn)'; $('oi').textContent = `${fmt(oiNow / 1e9, 2)} млрд $ · ${pct(oiCh, 1)}`; }
  const cl = a => a.slice(0, -1).map(x => Math.log(+x[4]));
  const yb = cl(dB), ye = cl(dE), ys = cl(dS), i0 = yb.length - 90;
  const res = ols(yb.slice(i0), ye.slice(i0).map((v, i) => [v, ys[i0 + i]])), sd = Math.sqrt(res.reduce((s, x) => s + x * x, 0) / res.length), z = res[res.length - 1] / sd;
  const Q = [];
  Q.push({ n: 'BTC спрямо ETH и SOL', v: (z > 0 ? '+' : '') + fmt(z, 2) + ' σ', f: z > 1.5 ? 'short' : z < -1.5 ? 'long' : 'n', s: -z / 2.5,
    w: z > 1.5 ? 'BTC е скъп спрямо ETH и SOL (90 дни): склонен да се върне надолу' : z < -1.5 ? 'BTC е евтин спрямо ETH и SOL (90 дни): склонен да се върне нагоре' : 'в нормалната си връзка с ETH и SOL (90 дни)' });
  const rets = dB.slice(-31, -1).map((x, i, a) => i ? Math.log(+x[4] / +a[i - 1][4]) : null).filter(x => x != null);
  const rv = Math.sqrt(rets.reduce((s, x) => s + x * x, 0) / rets.length * 365) * 100;
  window.amsQuantCtx = Q; setLayer('quant', [...(window.amsQuantBot || []), ...Q]);
  setLayer('of', F);
  btcPx = +prem.markPrice; btcRv = rv; btcOpen = +dB[dB.length - 1][1];   // today's open of bitcoin, for its IV walls when the chart is on another contract
  try { setLayer('opt', await loadOptions(+prem.markPrice, rv)); }
  catch (e) { if (optShown() === 'BTCUSDT') optErr(e); }
}

// Options exist on a few contracts only (Binance's own list says which). The bot always gets bitcoin's; the Options tab shows the chosen contract's when it has options, otherwise bitcoin's.
let optB = null, OPTU = null, optInfoC = null, btcPx = 0, btcRv = 0, btcOpen = 0, optOn = null, OD = 0, OP = 0, OUNIT = 'BTC';   // OD, OP: decimals of the strikes and of the prices on the tab
const optInfo = () => optInfoC && Date.now() - optInfoC.at < 300e3 ? optInfoC.p : (optInfoC = { at: Date.now(), p: api('eapi', '/eapi/v1/exchangeInfo').then(j => { const had = OPTU; OPTU = new Set(j.optionSymbols.map(x => x.underlying)); if (!had) symLabels(); return j; }).catch(e => { optInfoC = null; throw e; }) }).p;
const optShown = () => !isBTC() && OPTU && OPTU.has(SYM) ? SYM : 'BTCUSDT';
const optBlank = () => { optOn = null; skew = null; last.drawLadder = last.drawGex = null;   // the contract on the tab changed: nothing of the old one stays on screen while the new one loads
  for (const id of ['ladder', 'gexsvg', 'skewsvg']) { const el = $(id); if (el) el.innerHTML = ''; } for (const id of ['optkv', 'gexkv', 'skewkv']) { const el = $(id); if (el) el.innerHTML = '<span class="skel">Зареждане…</span>'; }
  for (const id of ['optsub', 'gexsub', 'skewsub', 'surfsub']) { const el = $(id); if (el) el.textContent = ''; } const ou = $('optund'); if (ou) ou.textContent = ' · ' + optShown(); if (window.amsSurface) window.amsSurface.set({ xs: [], z: [], yl: [], lo: 0, hi: 5, xl: [], xn: [] }); };
const optErr = e => { $('ladder').innerHTML = ''; $('optkv').innerHTML = `<p class="err">Опциите не са достъпни: ${esc(e.message)}. Опитвам пак.</p>`; };
const kf = v => fmt(v, OD), kp = v => fmt(v, OP), kshort = k => OUNIT === 'BTC' ? (k % 1000 ? (k / 1000).toFixed(1) : k / 1000) + 'k' : fmt(k, OD);   // strikes and prices in the Options tab, in the decimals its contract has
async function loadOptions(S, rv, und = 'BTCUSDT') {
  const main = und === 'BTCUSDT', asset = und.replace(/USDT$/, ''), pre = asset + '-';   // main: bitcoin, for the bot and the lines on the chart
  const info = await optInfo(), now = Date.now();
  const exps = [...new Set(info.optionSymbols.filter(s => s.underlying === und).map(s => s.symbol.split('-')[1]))].sort();
  const toT = e => Date.UTC(2000 + +e.slice(0, 2), +e.slice(2, 4) - 1, +e.slice(4, 6), 8);
  let near = exps.filter(e => toT(e) - now > 864e5).slice(0, 6); if (!near.length) near = exps.filter(e => toT(e) > now).slice(0, 6);   // a contract with one expiry that is less than a day away still has it
  if (!near.length) throw new Error('няма активни падежи за ' + asset);
  const [marks, ...ois] = await Promise.all([api('eapi', '/eapi/v1/mark?underlying=' + und), ...near.map(e => api('eapi', `/eapi/v1/openInterest?underlyingAsset=${asset}&expiration=${e}`))]);
  const mk = new Map(marks.map(m => [m.symbol, m])), show = und === optShown();
  if (main) optB = { S, at: now, marks, near: exps.filter(e => toT(e) > now).slice(0, 8).map(e => [e, toT(e)]) };   // bitcoin's chain for the Quant tab (probabilities by expiry)   // the tab is drawn only by the contract it shows
  if (show) { optOn = und; OUNIT = window.amsOptUnit = asset; OD = main ? 0 : Math.min(4, Math.max(0, ...info.optionSymbols.filter(s => s.underlying === und).map(s => (s.symbol.split('-')[2].split('.')[1] || '').length))); OP = main ? 0 : Math.max(OD, S >= 1000 ? 0 : S >= 100 ? 1 : S >= 1 ? 2 : 4);
    const ou = $('optund'); if (ou) ou.textContent = ' · ' + und; }
  if (show) { // IV surface (surface.js): every expiry's implied volatility by delta, out-of-the-money puts on the left and calls on the right
    const xs = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90], z = [], yl = [];
    for (const e of exps) { if (toT(e) - now < 6 * 3600e3) continue;
      const pt = marks.filter(m => m.symbol.startsWith(pre) && m.symbol.split('-')[1] === e && +m.markIV > 0).map(m => { const d = +m.delta, v = +m.markIV * 100;
        return m.symbol.endsWith('-C') ? (d > 0.03 && d <= 0.5 ? [100 - d * 100, v] : null) : (d < -0.03 && d >= -0.5 ? [-d * 100, v] : null); }).filter(Boolean).sort((p, q) => p[0] - q[0]);
      if (pt.length < 5 || pt[0][0] > 30 || pt.at(-1)[0] < 70) continue;   // an expiry with too few quotes would draw a made-up shape
      z.push(xs.map(x => { const i = pt.findIndex(q => q[0] >= x); if (i <= 0) return (i === 0 ? pt[0] : pt.at(-1))[1]; const p = pt[i - 1], q = pt[i]; return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0] || 1); }));
      yl.push(e.slice(4, 6) + '.' + e.slice(2, 4)); }
    const fl = z.flat(), lo = fl.length ? Math.floor(Math.min(...fl) / 5) * 5 : 0, hi = fl.length ? Math.max(lo + 5, Math.ceil(Math.max(...fl) / 5) * 5) : 5;
    if (window.amsSurface) window.amsSurface.set({ xs, z, yl, lo, hi, xl: xs.map(x => ({ 10: '10Δ пут', 25: '25Δ пут', 50: 'ATM', 75: '25Δ кол', 90: '10Δ кол' })[x] || ''), xn: xs.map(x => x === 50 ? 'ATM' : x < 50 ? x + 'Δ пут' : (100 - x) + 'Δ кол') });
    const ss = $('surfsub'); if (ss) ss.textContent = z.length ? `${z.length} ${z.length === 1 ? 'падеж' : 'падежа'} · ${optSrc(und)} опции · обновено ${new Date().toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia' })}` : 'няма данни'; }
  const all = ois.flat().map(o => { const [, e, k, t] = o.symbol.split('-'); return { e, k: +k, t, oi: +o.sumOpenInterest, m: mk.get(o.symbol) }; }).filter(o => o.oi > 0);
  const calls = all.filter(o => o.t === 'C'), puts = all.filter(o => o.t === 'P');
  if (show) dispatchEvent(new CustomEvent('ams-opt', { detail: { und, asset, rows: near.map(e => ({ e, c: calls.filter(o => o.e === e).reduce((s, o) => s + o.oi, 0), p: puts.filter(o => o.e === e).reduce((s, o) => s + o.oi, 0) })).filter(r => r.c + r.p > 0)  } }));   // put/call by expiry for the Volatility tab (vol.js)
  const pcr = puts.reduce((s, o) => s + o.oi, 0) / (calls.reduce((s, o) => s + o.oi, 0) || 1);
  const e1 = near.find(e => toT(e) - now < 8 * 864e5) || near[0], x1 = all.filter(o => o.e === e1);
  const strikes = [...new Set(x1.map(o => o.k))].sort((a, b) => a - b);
  const pain = strikes.map(K => [K, x1.reduce((s, o) => s + o.oi * (o.t === 'C' ? Math.max(0, K - o.k) : Math.max(0, o.k - K)), 0)]).sort((a, b) => a[1] - b[1])[0];
  const byK = arr => { const m = new Map(); for (const o of arr) m.set(o.k, (m.get(o.k) || 0) + o.oi); return m; };
  const cM = byK(calls), pM = byK(puts);
  const cWall = [...cM].filter(([k]) => k > S).sort((a, b) => b[1] - a[1])[0], pWall = [...pM].filter(([k]) => k < S).sort((a, b) => b[1] - a[1])[0];
  // IV walls + skew monitor: the nearest expiry's implied volatility by strike (puts below the price, calls above), like the Quantpad video
  const e0 = exps.find(e => toT(e) - now > 12 * 3600e3), m0 = e0 ? marks.filter(m => m.symbol.startsWith(pre) && m.symbol.split('-')[1] === e0 && +m.markIV > 0)   /* the feed also carries ETH, BNB... */.map(m => ({ k: +m.symbol.split('-')[2], t: m.symbol.split('-')[3], iv: +m.markIV, d: +m.delta })) : [];
  if (m0.length) {
    const kN = m0.reduce((b, m) => Math.abs(m.k - S) < Math.abs(b - S) ? m.k : b, m0[0].k), ivs = m0.filter(m => m.k === kN).map(m => m.iv), iv0 = ivs.reduce((a, b) => a + b, 0) / ivs.length;
    const day0 = Math.floor(now / 864e5) * 864e5, bar = SYM === und && ovX && ovX.find(x => x.t === day0), byK = new Map();   // the day's open comes from the chart, so only when the chart is on this contract
    for (const m of m0) { const o = byK.get(m.k) || {}; o[m.t] = m.iv; byK.set(m.k, o); }
    const pts = [...byK].filter(([k]) => Math.abs(k / S - 1) <= 0.2).map(([k, o]) => [k, (k === kN ? iv0 : k < S ? (o.P || o.C) : (o.C || o.P)) * 100]).sort((a, b) => a[0] - b[0]);
    const d25 = (t, d) => m0.filter(m => m.t === t && isFinite(m.d)).sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d))[0], p25 = d25('P', -0.25), c25 = d25('C', 0.25);
    const sk = { S, open: bar ? bar.o : main && btcOpen ? btcOpen : S, iv0, e: e0, pts, rr: p25 && c25 ? (p25.iv - c25.iv) * 100 : null };
    if (main) { skewB = sk; setIvw(); } if (show) { skew = sk; renderSkew(); }
  }
  if (main) { walls = { c: cWall && cWall[0], p: pWall && pWall[0], pain: pain && pain[0] }; setLines(); }
  const gex = all.reduce((s, o) => s + (o.m ? +o.m.gamma * o.oi * S * S * 0.01 * (o.t === 'C' ? 1 : -1) : 0), 0);
  const eIV = near.find(e => toT(e) - now > 6 * 864e5) || near[near.length - 1];
  const atm = all.filter(o => o.e === eIV && o.m).sort((a, b) => Math.abs(a.k - S) - Math.abs(b.k - S))[0];
  const iv = atm ? +atm.m.markIV * 100 : null;
  const dPain = pain ? (S / pain[0] - 1) * 100 : 0, days = Math.max(0, Math.round((toT(e1) - now) / 864e5));
  const gv = gexVanna(all, S, toT, now, show, main ? 1 : (btcPx || S) / S), pk = v => main ? fmt(v) : kf(v);
  if (show) { drawLadder(S, cM, pM, pain && pain[0]);
  { const nz = near.filter(e => calls.some(o => o.e === e && o.oi > 0) || puts.some(o => o.e === e && o.oi > 0)), le = nz[nz.length - 1] || near[near.length - 1];   // an expiry with no open options is not counted
    $('optsub').textContent = `${optSrc(und)} · ${nz.length} ${nz.length === 1 ? 'падеж' : 'падежа'} до ${le.slice(4, 6)}.${le.slice(2, 4)}`; }
  $('optkv').innerHTML = [['Max pain (' + e1.slice(4, 6) + '.' + e1.slice(2, 4) + ', след ' + days + ' д.)', pain ? pk(pain[0]) : '–'], ['Пут/кол', fmt(pcr, 2)],
    ['Стена кол (над цената)', cWall ? `${pk(cWall[0])} · ${fmt(cWall[1], 0)} ${asset}` : '–'], ['Стена пут (под цената)', pWall ? `${pk(pWall[0])} · ${fmt(pWall[1], 0)} ${asset}` : '–'],
    ['Гама на дилърите', `${gex >= 0 ? '+' : ''}${fmt(gex / 1e6, Math.abs(gex) < 1e6 ? 2 : 1)} млн $ / 1%`], ['Очаквана / реална волат.', `${iv ? fmt(iv, 0) : '–'}% / ${fmt(rv, 0)}%`]]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join(''); }
  return [...gv.factors,
    { n: 'Max pain на опциите', v: pain ? pk(pain[0]) : '–', f: days <= 7 && dPain > 2 ? 'short' : days <= 7 && dPain < -2 ? 'long' : 'n', s: days <= 7 ? -dPain / 5 : 0,
      w: days <= 7 && Math.abs(dPain) > 2 ? `цената е ${pct(dPain, 1)} от max pain; до падежа често се дърпа към нея` : `цената е ${pct(dPain, 1)} от max pain; близо е или падежът е далеч` },
    { n: 'Пут/кол съотношение', v: fmt(pcr, 2), f: pcr > 1.2 ? 'long' : pcr < 0.6 ? 'short' : 'n', s: (pcr - 0.9) / 0.6, w: pcr > 1.2 ? 'много защити срещу срив: страх, често близо до дъно' : pcr < 0.6 ? 'много залози нагоре: алчност, често близо до връх' : 'нормален баланс между страх и алчност' },
    { n: 'Гама на дилърите', v: gex >= 0 ? 'положителна' : 'отрицателна', f: 'n', s: 0, w: gex >= 0 ? 'дилърите успокояват пазара: по-малки движения' : 'дилърите усилват движенията: стопът се удря по-лесно' },
    { n: 'Очакван срещу реален ход', v: `${iv ? fmt(iv, 0) : '–'}% / ${fmt(rv, 0)}%`, f: 'n', s: 0, w: iv && iv > rv * 1.25 ? 'опциите чакат по-голямо движение от досегашното' : iv && iv < rv * 0.8 ? 'опциите са спокойни спрямо реалния ход' : 'очакваното и реалното движение са близки' },
  ];
}

// GEX and vanna per strike (dealers assumed long calls, short puts, the usual convention)
const Ninv = p => { p = Math.min(0.999, Math.max(0.001, p)); const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924],
  b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857], c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878],
  d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742], pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); };
let skew = null, skewB = null;   // skew: what the Options tab shows; skewB: bitcoin's, for the IV lines on the chart
const ivOpen = () => { try { return localStorage.getItem('ams_ivref') !== 'now'; } catch { return true; } };
function setIvw() { if (!skewB) return; const ref = ivOpen() ? skewB.open : skewB.S; ivw = { ref, s: ref * skewB.iv0 * Math.sqrt(1 / 365), iv: skewB.iv0 * 100, e: skewB.e }; }
function renderSkew() {   // the IV walls (from the day's open or from the price now) and the skew curve of the contract on the tab
  if (!skew) return;
  const useOpen = ivOpen(), ref = useOpen ? skew.open : skew.S, ivw = { ref, s: ref * skew.iv0 * Math.sqrt(1 / 365) }, fmt = (v, d) => d == null ? kp(v) : window.ams.fmt(v, d);   // prices here in the contract's decimals
  if (!$('skewsvg')) return;
  for (const b of document.querySelectorAll('#ivref button')) { b.classList.toggle('on', (b.dataset.r === 'open') === useOpen); b.setAttribute('aria-pressed', (b.dataset.r === 'open') === useOpen); }
  const P = skew.pts, W = 380, H = 150, L = 36, R = 8, T = 12, B = 20;
  $('skewsub').textContent = `падеж ${skew.e.slice(4, 6)}.${skew.e.slice(2, 4)} · ATM ${fmt(skew.iv0 * 100, 1)}%`;
  if (P.length >= 3) {
    const k0 = P[0][0], k1 = P[P.length - 1][0], lo = Math.min(...P.map(p => p[1])), hi = Math.max(...P.map(p => p[1])), pad = (hi - lo) * 0.12 || 1;
    const X = k => L + (k - k0) / (k1 - k0) * (W - L - R), Y = v => T + (hi + pad - v) / (hi - lo + 2 * pad) * (H - T - B), xs = X(Math.min(k1, Math.max(k0, skew.S)));
    const d = P.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    $('skewsvg').setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('skewsvg').innerHTML = `<path d="${d}L${X(k1).toFixed(1)} ${H - B}L${L} ${H - B}Z" fill="rgba(179,136,255,.10)"/>`
      + [hi, (hi + lo) / 2, lo].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(var(--w),.06)"/><text x="${L - 5}" y="${Y(v) + 3}" text-anchor="end" class="sk-t">${fmt(v, 0)}%</text>`).join('')
      + `<line x1="${xs}" x2="${xs}" y1="${T}" y2="${H - B}" stroke="#8b8f96" stroke-dasharray="3 3"/><text x="${Math.min(W - R - 34, Math.max(L + 34, xs))}" y="8" text-anchor="middle" class="sk-t sk-s">цена ${fmt(skew.S)}</text>`
      + `<path d="${d}" fill="none" stroke="#b388ff" stroke-width="1.8" stroke-linejoin="round"/>` + P.map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="1.8" fill="#b388ff"><title>${kf(p[0])}: ${fmt(p[1], 1)}%</title></circle>`).join('')
      + `<text x="${L}" y="${H - 6}" class="sk-t">${kf(k0)} · путове</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="sk-t">колове · ${kf(k1)}</text>`;
  } else $('skewsvg').innerHTML = '';
  const rr = skew.rr;
  $('skewkv').innerHTML = [[`IV стени днес ±1σ (от ${useOpen ? 'отварянето' : 'цената сега'} ${fmt(ref)})`, `${fmt(ref - ivw.s)} – ${fmt(ref + ivw.s)}`], ['±2σ', `${fmt(ref - 2 * ivw.s)} – ${fmt(ref + 2 * ivw.s)}`],
    ['Наклон (25Δ пут − кол)', rr == null ? 'няма делта' : `${rr >= 0 ? '+' : '−'}${fmt(Math.abs(rr), 1)} пункта`], ['Какво значи', rr == null ? '–' : rr > 1.5 ? 'путовете са по-скъпи: пазарът се пази от спад' : rr < -1.5 ? 'коловете са по-скъпи: пазарът гони нагоре' : 'балансирано']]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('#ivref button'); if (!b) return; try { localStorage.setItem('ams_ivref', b.dataset.r); } catch {} renderSkew(); setIvw(); setLines(); drawOv(); });
function gexVanna(all, S, toT, now, show = true, q1 = 1) {   // q1: how many units of this contract are worth one bitcoin (the limits below were set for BTC)
  const G = new Map(), Vn = new Map(); let vexT = 0, gexT = 0;
  for (const o of all) {
    if (!o.m) continue;
    const sg = o.t === 'C' ? 1 : -1, gx = +o.m.gamma * o.oi * S * S * 0.01 * sg; G.set(o.k, (G.get(o.k) || 0) + gx); gexT += gx;
    const iv = +o.m.markIV, T = Math.max(1 / 365, (toT(o.e) - now) / 365 / 864e5), dl = +o.m.delta;
    if (!(iv > 0) || !isFinite(dl)) continue;
    const d1 = Ninv(o.t === 'C' ? dl : dl + 1), d2 = d1 - iv * Math.sqrt(T), vanna = -Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) * d2 / iv;
    const vx = sg * vanna / 100 * o.oi; Vn.set(o.k, (Vn.get(o.k) || 0) + vx); vexT += vx;   // BTC dealers buy if IV falls 1 point
  }
  const ks = [...G.keys()].sort((a, b) => a - b); let cum = 0, flip = null;
  for (let i = 0; i < ks.length; i++) { const p = cum; cum += G.get(ks[i]); if (i && p < 0 && cum >= 0 && flip == null) flip = ks[i]; }
  const hasV = Vn.size > 0, vTop = [...Vn].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0], U = q1 === 1 ? 'BTC' : OUNIT, pk = v => q1 === 1 ? fmt(v) : kf(v);
  if (show) { drawGex(S, G, Vn, flip);
  $('gexsub').textContent = flip ? `гама сменя знака около ${pk(flip)}` : '';
  $('gexkv').innerHTML = [['Обща гама', `${gexT >= 0 ? '+' : '−'}${fmt(Math.abs(gexT) / 1e6, Math.abs(gexT) < 1e6 ? 2 : 1)} млн $ / 1%`], ['Гама обръщане', flip ? pk(flip) : 'няма в обхвата'],
    ['Vanna: IV пада 1 пункт', hasV ? `дилърите ${vexT >= 0 ? 'купуват' : 'продават'} ≈ ${fmt(Math.abs(vexT), 1)} ${U}` : 'няма делта'], ['Най-силна vanna', vTop ? `${pk(vTop[0])} · ${fmt(vTop[1], 1)} ${U}` : '–']]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join(''); }
  const F = [];
  if (flip) F.push({ n: 'Гама обръщане', v: pk(flip), f: 'n', s: 0, w: S > flip ? 'цената е над нивото: дилърите гасят движенията, по-спокойно' : 'цената е под нивото: дилърите усилват движенията, стопът се удря по-лесно' });
  if (hasV) F.push({ n: 'Vanna на дилърите', v: `${vexT >= 0 ? '+' : ''}${fmt(vexT, 1)} ${U} / пункт IV`, f: Math.abs(vexT) < 5 * q1 ? 'n' : vexT > 0 ? 'long' : 'short', s: clamp(vexT / (40 * q1)) * 0.5,
    w: vexT > 0 ? 'ако волатилността спада, дилърите купуват (vanna поддръжка)' : 'ако волатилността спада, дилърите продават; ако расте, купуват' });
  return { factors: F };
}
const last = {};   // the options charts are drawn to their own width: draw them again when the layout changes or their tab is shown
const applyPrefs = () => { readPref(); chart.applyOptions({ crosshair: { mode: PREF.cross === 'magnet' ? 1 : 0 }, grid: { vertLines: { visible: PREF.grid !== false }, horzLines: { visible: PREF.grid !== false } } }); setPriceFmt();
  if (kS.getPane().paneIndex() === 1) { try { chart.panes()[1].setHeight(winH()); } catch (e) {} } linesKey = ''; try { setLines(); } catch (e) {} const lp = forming ? forming.c : mark; if (lp) $('px').textContent = pf(lp); if (forming) showForming(); };
addEventListener('ams-prefs', applyPrefs); setTimeout(applyPrefs, 0);
addEventListener('ams-theme', () => {   // the chart, its lines and the drawn cards take their colours from the theme
  chart.applyOptions({ layout: { textColor: amsC('mute'), panes: { separatorColor: amsC('line') } }, grid: { vertLines: { color: amsA('w', .045) }, horzLines: { color: amsA('w', .045) } },
    crosshair: { vertLine: { color: amsA('acc', .45), labelBackgroundColor: amsC('acc') }, horzLine: { color: amsA('acc', .45), labelBackgroundColor: amsC('acc') } }, timeScale: { borderColor: amsC('line') }, rightPriceScale: { borderColor: amsC('line') } });
  e24.applyOptions({ color: amsC('acc') }); e39.applyOptions({ color: amsC('mute') }); for (const l of kLv) l.applyOptions({ color: amsA('mute', .7) });
  linesKey = ''; try { setLines(); } catch (e) {} drawOv(); if (window.amsRedraw) window.amsRedraw(); if (window.amsDrawFit) window.amsDrawFit(); if (window.amsPosDraw) window.amsPosDraw();
});
window.amsRedraw = () => { if (last.drawLadder) drawLadder(...last.drawLadder); if (last.drawGex) drawGex(...last.drawGex); };
addEventListener('resize', () => { clearTimeout(last.t); last.t = setTimeout(window.amsRedraw, 200); });
function drawGex(S, G, Vn, flip) {
  last.drawGex = [S, G, Vn, flip];
  const svg = $('gexsvg'), W = Math.max(280, svg.clientWidth || 380);
  const ks = [...G.keys()].filter(k => Math.abs(k / S - 1) <= 0.12).sort((a, b) => b - a);
  if (!ks.length) { svg.innerHTML = ''; return; }
  const row = 15, H = ks.length * row + 22, mid = W / 2, half = mid - 40, mx = Math.max(...ks.map(k => Math.abs(G.get(k))), 1), vm = Math.max(...ks.map(k => Math.abs(Vn.get(k) || 0)), 1e-9);
  let out = `<line x1="${mid}" y1="14" x2="${mid}" y2="${H}" stroke="var(--line2)"/><text x="2" y="10" font-size="10" fill="var(--mute)">− гама (усилва)</text><text x="${W - 2}" y="10" text-anchor="end" font-size="10" fill="var(--mute)">+ гама (гаси)</text>`;
  ks.forEach((k, i) => {
    const y = 18 + i * row, g = G.get(k), w = Math.max(1, Math.abs(g) / mx * half), v = Vn.get(k) || 0, vw = Math.abs(v) / vm * half;
    out += `<rect x="${g >= 0 ? mid : mid - w}" y="${y + 2}" width="${w}" height="${row - 6}" rx="2" fill="${g >= 0 ? '#0ecb81' : '#f6465d'}" opacity=".75"/>`;
    if (v) out += `<rect x="${v >= 0 ? mid : mid - vw}" y="${y + row - 4}" width="${Math.max(1, vw)}" height="2" fill="var(--acc)"/>`;
    out += `<text x="4" y="${y + row - 4}" font-size="9.5" fill="${k === flip ? 'var(--acc2)' : 'var(--mute)'}" font-family="JetBrains Mono, monospace">${kshort(k)}</text>`;
  });
  const yP = 18 + ks.findIndex(k => k <= S) * row - 1;
  if (yP > 18) out += `<line x1="0" y1="${yP}" x2="${W}" y2="${yP}" stroke="var(--acc)" stroke-dasharray="3 3"/><text x="${W - 2}" y="${yP - 3}" text-anchor="end" font-size="10" fill="var(--acc)" font-family="JetBrains Mono, monospace">цена ${kp(S)}</text>`;
  out += `<text x="${W - 2}" y="${H - 2}" text-anchor="end" font-size="9.5" fill="var(--acc)">тънка черта = vanna</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = out;
}
function drawLadder(S, cM, pM, pain) {
  last.drawLadder = [S, cM, pM, pain];
  const svg = $('ladder'), W = Math.max(280, svg.clientWidth || 380);
  const ks = [...new Set([...cM.keys(), ...pM.keys()])].filter(k => Math.abs(k / S - 1) <= 0.12).sort((a, b) => b - a);
  if (!ks.length) { svg.innerHTML = ''; return; }
  const row = 15, H = ks.length * row + 8, mid = W / 2, max = Math.max(...ks.map(k => Math.max(cM.get(k) || 0, pM.get(k) || 0)), 1), half = mid - 58;
  let out = `<line x1="${mid}" y1="0" x2="${mid}" y2="${H}" stroke="var(--line2)"/>`;
  ks.forEach((k, i) => {
    const y = 4 + i * row, c = cM.get(k) || 0, p = pM.get(k) || 0;
    out += `<rect x="${mid + 26}" y="${y + 2}" width="${Math.max(1, c / max * half)}" height="${row - 5}" rx="2" fill="#0ecb81" opacity=".75"/>`;
    out += `<rect x="${mid - 26 - Math.max(1, p / max * half)}" y="${y + 2}" width="${Math.max(1, p / max * half)}" height="${row - 5}" rx="2" fill="#f6465d" opacity=".75"/>`;
    out += `<text x="${mid}" y="${y + row - 4}" text-anchor="middle" font-size="9.5" fill="${k === pain ? 'var(--acc2)' : 'var(--mute)'}" font-family="JetBrains Mono, monospace">${kshort(k)}</text>`;
  });
  const yP = 4 + ks.findIndex(k => k <= S) * row - 1;
  if (yP > 0) out += `<line x1="0" y1="${yP}" x2="${W}" y2="${yP}" stroke="var(--acc)" stroke-dasharray="3 3"/><text x="${W - 2}" y="${yP - 3}" text-anchor="end" font-size="10" fill="var(--acc)" font-family="JetBrains Mono, monospace">цена ${kp(S)}</text>`;
  out += `<text x="2" y="10" font-size="10" fill="var(--mute)">пут</text><text x="${W - 2}" y="10" text-anchor="end" font-size="10" fill="var(--mute)">кол</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.innerHTML = out;
}

// ---------- loops ----------
let liveAt = 0;   // when the price last arrived; the clock in the header ticks every second but says "live" only while data keeps coming
const clock = () => { if (liveAt && Date.now() - liveAt < 20000) $('upd').innerHTML = '<span class="lw">на живо · </span>' + new Date().toLocaleTimeString('bg-BG');   /* on a phone only the green dot and the time stay */ else if (liveAt) { $('upd').textContent = 'няма връзка с Binance'; $('dot').className = 'dot off'; } };
setInterval(clock, 1000);
function onMark(p, nextFunding) {
  prevMark = mark; mark = p;
  const el = $('px'); if (!forming) el.textContent = pf(mark);
  if (!forming && prevMark != null && mark !== prevMark) { el.classList.remove('up', 'dn'); el.classList.add(mark > prevMark ? 'up' : 'dn'); setTimeout(() => el.classList.remove('up', 'dn'), 900); }
  const left = nextFunding - Date.now(); $('fundt').textContent = isFx() ? 'спот · без funding' : left > 0 ? `funding · след ${Math.floor(left / 3600e3)}ч ${Math.floor(left % 3600e3 / 60e3)}м` : 'funding';
  liveAt = Date.now(); clock(); $('dot').className = 'dot';
  if (isBTC() && bot && bot.res.pos) renderPos();
}
async function tickPrice() {
  if (streamLive()) return;   // the stream brings the mark price every second
  const sym = SYM;
  try { const p = await api('fapi', `/fapi/v1/premiumIndex?symbol=${sym}`); if (sym === SYM) onMark(+p.markPrice, +p.nextFundingTime);
  } catch (e) { liveAt = 0; $('upd').textContent = isFx() ? 'няма връзка с Kraken' : 'няма връзка с Binance'; $('dot').className = 'dot off'; }
}
// ---------- macro: FRED (Fed balance sheet, TGA, reverse repo, dollar, yields, Fed funds) and CFTC COT for CME bitcoin ----------
async function fredS(id) {
  const t = await fetch(local || window.AMS_SERVED ? `/m/fred?id=${id}` : `data/fred_${id}.csv`, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('FRED ' + id); return r.text(); });
  return t.trim().split('\n').slice(1).map(l => { const [d, v] = l.split(','); return [Date.parse(d), v == null || v.trim() === '' || v.trim() === '.' ? NaN : +v]; })   /* empty = no data that day (holiday), not 0 */.filter(x => isFinite(x[0]) && isFinite(x[1]));
}
const asOf = (s, t) => { let v = null; for (const [d, x] of s) { if (d > t) break; v = x; } return v; };
const ago = (s, days) => asOf(s, s[s.length - 1][0] - days * 864e5);
function spark(pts, color) {   // pts: [t, v] for the last 12 months
  if (pts.length < 2) return '';
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys) || 1;
  const d = pts.map(([t, v], i) => `${i ? 'L' : 'M'}${((t - x0) / (x1 - x0 || 1) * 200).toFixed(1)} ${(36 - (v - y0) / (y1 - y0 || 1) * 32).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 200 38" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
async function loadMacro() {
  const ids = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'DTWEXBGS', 'DGS10', 'T10Y2Y', 'DFF', 'T5YIE', 'DCOILWTICO'];
  const got = await Promise.allSettled([...ids.map(fredS), fetch(local || window.AMS_SERVED ? '/m/cot' : 'data/cot.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('COT'); return r.json(); })]);
  const S = {}; ids.forEach((id, i) => { if (got[i].status === 'fulfilled' && got[i].value.length) S[id] = got[i].value; });
  const cot = got[ids.length].status === 'fulfilled' ? got[ids.length].value : null;
  const F = [], cards = [], yr = Date.now() - 365 * 864e5, last12 = s => s.filter(p => p[0] >= yr);
  if (S.WALCL && S.WTREGEN && S.RRPONTSYD) {
    const nl = S.WALCL.filter(p => p[0] >= yr - 120 * 864e5).map(([t, w]) => [t, w / 1000 - asOf(S.WTREGEN, t) / 1000 - asOf(S.RRPONTSYD, t)]).filter(p => isFinite(p[1]));
    const v = nl[nl.length - 1][1], c4 = (v / ago(nl, 28) - 1) * 100, c13 = (v / ago(nl, 91) - 1) * 100;
    F.push({ n: 'Ликвидност на Фед', v: `${fmt(v / 1000, 2)} трлн $ · ${pct(c4, 1)} за 4 седм.`, f: c4 > 1 ? 'long' : c4 < -1 ? 'short' : 'n', s: c4 / 2,
      w: `баланс на Фед минус сметката на хазната и обратното репо; за 3 месеца ${pct(c13, 1)}. ` + (c4 > 1 ? 'повече пари в системата: попътен вятър за BTC' : c4 < -1 ? 'парите се изтеглят: насрещен вятър' : 'без голяма промяна') });
    cards.push(['Ликвидност на Фед', `${fmt(v / 1000, 2)} трлн $`, last12(nl), 'var(--acc)', 28, F[F.length - 1].f]);
  }
  if (S.DTWEXBGS) { const s = S.DTWEXBGS, v = s[s.length - 1][1], c = (v / ago(s, 30) - 1) * 100;
    F.push({ n: 'Доларът (широк индекс)', v: `${fmt(v, 1)} · ${pct(c, 1)} за месец`, f: c > 1 ? 'short' : c < -1 ? 'long' : 'n', s: -c / 2, w: c > 1 ? 'силен долар обикновено натиска BTC надолу' : c < -1 ? 'слаб долар обикновено помага на BTC' : 'доларът е стабилен' });
    cards.push(['Долар', fmt(v, 1), last12(s), 'var(--body)', 30, F[F.length - 1].f]); }
  if (S.DGS10) { const s = S.DGS10, v = s[s.length - 1][1], bp = (v - ago(s, 30)) * 100;
    F.push({ n: '10-годишна доходност (САЩ)', v: `${fmt(v, 2)}% · ${bp >= 0 ? '+' : ''}${fmt(bp)} б.т. за месец`, f: bp > 15 ? 'short' : bp < -15 ? 'long' : 'n', s: -bp / 30, w: bp > 15 ? 'лихвите растат: парите стават по-скъпи, лошо за риска' : bp < -15 ? 'лихвите падат: добре за риска' : 'без голяма промяна' });
    cards.push(['10г доходност', fmt(v, 2) + '%', last12(s), '#4c8dff', 30, F[F.length - 1].f]); }
  if (S.T10Y2Y) { const s = S.T10Y2Y, v = s[s.length - 1][1];
    F.push({ n: 'Крива 10г − 2г', v: `${v >= 0 ? '+' : ''}${fmt(v, 2)} п.п.`, f: 'n', s: 0, w: v < 0 ? 'обърната крива: пазарът чака забавяне на икономиката' : 'нормална крива' + (v - ago(s, 90) > 0.25 ? '; бързо се изправя, често преди спад на акциите' : '') });
    cards.push(['Крива 10г−2г', fmt(v, 2), last12(s), '#8b8f96', 30, F[F.length - 1].f]); }
  if (S.DFF) { const s = S.DFF, v = s[s.length - 1][1], c = v - ago(s, 90);
    F.push({ n: 'Лихва на Фед', v: `${fmt(v, 2)}% · ${c >= 0 ? '+' : ''}${fmt(c, 2)} за 3 мес.`, f: c < -0.2 ? 'long' : c > 0.2 ? 'short' : 'n', s: -c, w: c < -0.2 ? 'Фед намалява лихвите: повече ликвидност' : c > 0.2 ? 'Фед вдига лихвите' : 'Фед не мърда' });
    cards.push(['Лихва на Фед', fmt(v, 2) + '%', last12(s), 'var(--body)', 90, F[F.length - 1].f]); }
  if (S.T5YIE) { const s = S.T5YIE, v = s[s.length - 1][1], c = v - ago(s, 30);   // what the bond market prices for inflation (close cousin of the inflation swap in the video)
    F.push({ n: 'Очаквана инфлация (пазарът)', v: `${fmt(v, 2)}% · ${c >= 0 ? '+' : ''}${fmt(c, 2)} за месец`, f: c > 0.15 ? 'short' : c < -0.15 ? 'long' : 'n', s: -c / 0.3,
      w: '5-годишна инфлация, заложена в облигациите. ' + (c > 0.15 ? 'расте: Фед по-трудно ще сваля лихви, лошо за риска' : c < -0.15 ? 'пада: място за по-ниски лихви, добре за риска' : 'без голяма промяна') });
    cards.push(['Очаквана инфлация', fmt(v, 2) + '%', last12(s), 'var(--acc2)', 30, F[F.length - 1].f]); }
  if (S.DCOILWTICO) { const s = S.DCOILWTICO, v = s[s.length - 1][1], c = (v / ago(s, 30) - 1) * 100;
    F.push({ n: 'Петрол (WTI)', v: `${fmt(v, 1)} $ · ${pct(c, 1)} за месец`, f: c > 12 ? 'short' : c < -12 ? 'long' : 'n', s: -c / 25,
      w: c > 12 ? 'скок на петрола вдига инфлацията и натиска риска' : c < -12 ? 'евтин петрол сваля инфлацията: добре за риска' : 'петролът е стабилен' });
    cards.push(['Петрол WTI', fmt(v, 1) + ' $', last12(s), 'var(--body)', 30, F[F.length - 1].f]); }
  if (cot && cot.length >= 5) {
    const r = cot.map(x => ({ t: Date.parse(x.report_date_as_yyyy_mm_dd), lev: +x.lev_money_positions_long - +x.lev_money_positions_short, am: +x.asset_mgr_positions_long - +x.asset_mgr_positions_short })).sort((a, b) => a.t - b.t);
    const L = r[r.length - 1], P4 = r[r.length - 5], dAm = L.am - P4.am;
    F.push({ n: 'COT: CME биткойн фючърси', v: `фондове ${L.am >= 0 ? '+' : ''}${fmt(L.am)} · хедж фондове ${L.lev >= 0 ? '+' : ''}${fmt(L.lev)}`, f: dAm > 500 ? 'long' : dAm < -500 ? 'short' : 'n', s: clamp(dAm / 1500),
      w: `нетни договори (1 = 5 BTC) към ${new Date(L.t).toLocaleDateString('bg-BG', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\s*г\.?$/, '')}. Големите фондове за 4 седм.: ${dAm >= 0 ? '+' : ''}${fmt(dAm)}, ` + (dAm > 500 ? 'добавят лонгове' : dAm < -500 ? 'намаляват' : 'без голяма промяна') + '. Хедж фондовете често са в шорт заради арбитраж, не залагат срещу BTC.' });
    cards.push(['COT: фондове нето', fmt(L.am), r.filter(x => x.t >= yr).map(x => [x.t, x.am]), '#0ecb81', 28, F[F.length - 1].f]);
  }
  setLayer('macro', F.length ? F : []);
  if (!F.length) $('f-macro').innerHTML = '<p class="err">Макро данните не се заредиха. Пробвам пак след час.</p>';
  const arrow = (pts, days, f) => {   // up 45° / down at -45°: did it rise or fall over the period; green = good for BTC, red = bad, grey = neutral; a grey dash = it has not moved
    if (pts.length < 2) return ''; const last = pts[pts.length - 1], prev = asOf(pts, last[0] - days * 864e5); if (prev == null) return '';
    const ch = last[1] - prev, rel = Math.abs(ch) / (Math.abs(prev) || 1), up = ch > 0, flat = rel < 0.002, col = f === 'long' ? '#0ecb81' : f === 'short' ? '#f6465d' : '#8b8f96';
    const per = days >= 80 ? '3 месеца' : days >= 28 && days <= 30 ? (days === 28 ? '4 седмици' : 'месец') : days + ' дни', good = f === 'long' ? 'добре за BTC' : f === 'short' ? 'лошо за BTC' : 'неутрално';
    const t = flat ? `без промяна за ${per}` : `${up ? 'нагоре' : 'надолу'} за ${per} · ${good}`;
    return `<svg class="mca" viewBox="0 0 16 16" role="img" aria-label="${t}"><title>${t}</title><g transform="rotate(${flat ? 0 : up ? -45 : 45} 8 8)"><path d="${flat ? 'M3.5 8h9' : 'M2 8h11M9.5 4.5L13 8l-3.5 3.5'}" fill="none" stroke="${flat ? '#8b8f96' : col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
  };
  $('macrocharts').innerHTML = cards.map(([n, v, pts, c, days, f]) => `<div class="mcc"><span>${n}${arrow(pts, days, f)}</span><b>${v}</b>${spark(pts, c)}</div>`).join('');
}
async function tickMacro() { try { await loadMacro(); } catch (e) { $('f-macro').innerHTML = `<p class="err">Макро: ${esc(e.message)}</p>`; } }
async function tickBot() {
  try { if (!bot || Date.now() > bot.lastClose + 4 * 3600e3 + 20e3) await loadBot();
    if (needAlt() && (!altOk() || Date.now() > ALT.bars[ALT.bars.length - 1].t + 2 * TFMS[CTF] + 20e3)) { await loadAlt(); drawCurrent(); } }
  catch (e) { $('state').textContent = 'Няма данни от Binance'; $('statewhy').textContent = e.message + '. Проверявам пак след 30 секунди.'; }
}
async function loadHead() {   // everything about a contract that is not BTC: the header, Orderflow and ICT (for BTC the bot's own context fills them)
  if (isBTC()) return; const S = SYM, q = p => api('fapi', p).catch(() => null);
  if (isFx()) {   // a currency pair: the price, the change and the turnover from Kraken; funding, open interest and the futures order flow do not exist for it
    const t24 = await api('fapi', `/fapi/v1/ticker/24hr?symbol=${S}`); if (S !== SYM) return; const pc = +t24.priceChangePercent;
    $('fund').textContent = '–'; $('chg').textContent = pct(pc); $('chg').style.color = pc >= 0 ? 'var(--up)' : 'var(--dn)'; $('oi').textContent = '–'; $('volh').textContent = money(+t24.quoteVolume); $('volh').style.color = '';
    delete VS.of; delete VS.opt; if (optOn !== 'BTCUSDT' && btcPx) loadOptions(btcPx, btcRv).then(F => setLayer('opt', F)).catch(() => {});
  } else {
  const [prem, t24, oiH, lsA, lsT, tk, depth] = await Promise.all([api('fapi', `/fapi/v1/premiumIndex?symbol=${S}`), api('fapi', `/fapi/v1/ticker/24hr?symbol=${S}`), q(`/futures/data/openInterestHist?symbol=${S}&period=4h&limit=7`),
    q(`/futures/data/globalLongShortAccountRatio?symbol=${S}&period=4h&limit=1`), q(`/futures/data/topLongShortPositionRatio?symbol=${S}&period=4h&limit=1`), q(`/futures/data/takerlongshortRatio?symbol=${S}&period=4h&limit=2`), q(`/fapi/v1/depth?symbol=${S}&limit=1000`)]);
  if (S !== SYM) return; const o = ofFactors(S, prem, t24, oiH, lsA, lsT, tk, depth);
  $('fund').textContent = pct(o.fr, 4); $('chg').textContent = pct(o.pCh); $('chg').style.color = o.pCh >= 0 ? 'var(--up)' : 'var(--dn)';
  $('oi').textContent = o.oiNow ? `${money(o.oiNow)} · ${pct(o.oiCh, 1)}` : '–'; $('volh').textContent = money(+t24.quoteVolume); $('volh').style.color = '';
  VS.of = o.F;
  optInfo().then(async () => {   // the Options tab follows the contract when Binance has options on it (ETH, SOL, BNB, XRP, DOGE, gold, silver…)
    if (S !== SYM) return; symLabels(); if (!OPTU.has(S)) { delete VS.opt; if (optOn !== 'BTCUSDT' && btcPx) loadOptions(btcPx, btcRv).then(F => setLayer('opt', F)).catch(e => { if (optShown() === 'BTCUSDT') optErr(e); }); return; }
    try { const d = await api('fapi', `/fapi/v1/klines?symbol=${S}&interval=1d&limit=32`), r = d.slice(-31, -1).map((x, i, a) => i ? Math.log(+x[4] / +a[i - 1][4]) : null).filter(x => x != null);
      const F = await loadOptions(+prem.markPrice, Math.sqrt(r.reduce((a, x) => a + x * x, 0) / (r.length || 1) * 365) * 100, S); if (S !== SYM) return; VS.opt = F; renderFactors(); }
    catch (e) { if (S === SYM && optShown() === S) { optErr(e); VS.opt = []; renderFactors(); } }
  }).catch(() => {});
  }
  try { const X = CTF === '4h' && altOk() ? ALT.bars : indicators((await klinesN(S, '4h', 600)).filter(b => (b.closeT || b.t + TFMS['4h']) < Date.now())); if (S !== SYM) return;
    if (X.length > 80) { ictS = computeICT(X, []); ictS.sym = S; ictS.src = X; ictS.c = X[X.length - 1].c; VS.ict = ictS.factors; } } catch (e) { VS.ict = []; }
  renderFactors(); renderZones(); drawOv();
}
// ---------- Varchev's two rules for US stocks and index funds (he teaches them for stocks and indices): no entries in the first 30 minutes after the US open, and where the price stands against its 200-day average ----------
const NYH = '2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24'.split(' ');   // NYSE holidays (nyse.com)
const NYE = ['2026-11-27', '2026-12-24', '2027-11-26'];   // the days NYSE closes at 13:00
const NYF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
const nyAt = t => { const p = {}; for (const x of NYF.formatToParts(new Date(t))) p[x.type] = x.value; return { d: `${p.year}-${p.month}-${p.day}`, m: +p.hour * 60 + +p.minute, wd: p.weekday }; };
const nyDay = p => !/Sat|Sun/.test(p.wd) && !NYH.includes(p.d);
function usSession(t) {   // open now (and for how many minutes), or when it opens next
  const p = nyAt(t); if (nyDay(p) && p.m >= 570 && p.m < (NYE.includes(p.d) ? 780 : 960)) return { open: true, since: p.m - 570 };
  for (let k = 0; k < 12; k++) { let c = t + (k * 1440 + 570 - p.m) * 60e3; c += (570 - nyAt(c).m) * 60e3;   /* the second step fixes the hour when the clocks change in between */
    if (c > t && nyDay(nyAt(c))) return { open: false, next: Math.floor(c / 60e3) * 60e3 }; }
  return { open: false, next: null };
}
function usLastClose(t) {   // when the last regular session ended (16:00 New York, 13:00 on the short days)
  const p = nyAt(t);
  for (let k = 0; k < 12; k++) { let c = t - k * 864e5; const q = nyAt(c); if (!nyDay(q)) continue; const cm = NYE.includes(q.d) ? 780 : 960;
    c += (cm - q.m) * 60e3; c += (cm - nyAt(c).m) * 60e3; c = Math.floor(c / 60e3) * 60e3; if (c <= t && nyAt(c).d === q.d) return c; }
  return null;
}
const usKind = () => { const s = SLIST && SLIST.find(x => x[0] === SYM); return !!s && s[3] === 'EQUITY'; };
const dur = m => { m = Math.max(1, Math.ceil(m)); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? `${d} д ${h} ч` : h ? `${h} ч ${m % 60} мин` : `${m} мин`; };
const VIDX = { SPY: ['SP500', 'S&P 500'], QQQ: ['NASDAQ100', 'Nasdaq 100'] };   // for the two index funds the index itself is measured (FRED has its whole history)
let V200 = null;   // { sym, at, ...result }
let VPC = null;    // { sym, t, px }: what the contract cost when the exchange last closed, to show where it points before the next open
async function loadV200() {
  const S = SYM, base = (SLIST.find(x => x[0] === S) || [])[1], ix = VIDX[base];
  try {
    if (ix) { const s = await fredS(ix[0]); if (s.length < 200) throw new Error('FRED'); const L = s.slice(-200), last = L[199];
      V200 = { sym: S, at: Date.now(), name: ix[1], px: last[1], sma: L.reduce((a, x) => a + x[1], 0) / 200, asof: last[0], dec: 0 }; }
    else { const a = await api('fapi', `/fapi/v1/klines?symbol=${S}&interval=1d&limit=500`);
      const D = a.filter(x => x[6] < Date.now()).filter(x => { const d = new Date(x[0]), wd = d.getUTCDay(); return wd > 0 && wd < 6 && !NYH.includes(d.toISOString().slice(0, 10)); }).map(x => +x[4]);
      V200 = D.length < 200 ? { sym: S, at: Date.now(), n: D.length } : { sym: S, at: Date.now(), name: base, sma: D.slice(-200).reduce((p, c) => p + c, 0) / 200, live: true }; }
  } catch (e) { V200 = { sym: S, at: Date.now() - 3540e3, err: e.message }; }   // an error is tried again after a minute
}
const VCLOCK = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.4V6l1.8 1.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
function vRules() {
  const el = $('vrow'); if (!el) return; const us = usKind(); document.body.dataset.kind = us ? 'us' : ''; if (!us) { el.innerHTML = ''; el.dataset.h = ''; return; }
  const now = Date.now(), ss = usSession(now), hm = t => new Date(t).toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(/[^\d:]/g, '');
  const A = ss.open && ss.since < 30 ? ['no', '✗', `Първите 30 минути след отварянето на САЩ: не влизай. Остават ${30 - ss.since} мин.`]
    : ss.open ? ['ok', '✓', `Борсата в САЩ е отворена от ${dur(ss.since)}. Първите 30 минути минаха.`]
    : ss.next ? ['wait', VCLOCK, `Борсата в САЩ е затворена. Отваря след ${dur((ss.next - now) / 60e3)} (${hm(ss.next)} софийско време).`]
    : ['wait', VCLOCK, 'Борсата в САЩ е затворена.'];
  let C = null;   // before the open: the contract trades day and night, so its price now is where the market expects the stock to start
  if (!ss.open) { const lc = usLastClose(now);
    if (lc && (!VPC || VPC.sym !== SYM || VPC.t !== lc)) { const me = VPC = { sym: SYM, t: lc, px: null }; api('fapi', `/fapi/v1/klines?symbol=${SYM}&interval=1m&startTime=${lc - 60e3}&limit=1`).then(a => { if (VPC === me && a[0] && +a[0][0] === lc - 60e3) { me.px = +a[0][4]; vRules(); } }).catch(() => { setTimeout(() => { if (VPC === me) VPC = null; }, 60e3); }); }
    if (VPC && VPC.sym === SYM && VPC.px && mark != null) { const d = (mark / VPC.px - 1) * 100, up = d >= 0;
      C = [[up ? 'up' : 'dn', up ? '▲' : '▼', `Преди отварянето: договорът е на ${pf(mark)}, ${pct(d, 2)} спрямо затварянето на борсата (${pf(VPC.px)}).`], 'Договорът в Binance се търгува денонощно, затова цената му сега сочи откъде се очаква да тръгне акцията. Не е официалната предборсова цена на борсата.']; } }
  const whyA = 'Правило на Бисер Варчев: акции и индекси не се търгуват в първите 30 минути след отварянето на борсата в САЩ.';
  const v = V200 && V200.sym === SYM ? V200 : null; if (!v || now - v.at > 3600e3) loadV200().then(vRules);
  let B, whyB = 'Варчев гледа дневната графика спрямо 200-дневната средна.'; const whyC = ' Тук тя е по дневните свещи на договора в Binance, само в дните, в които борсата в САЩ работи.';
  if (!v) B = ['wait', VCLOCK, '200-дневна средна: зарежда се…'];
  else if (v.err) B = ['wait', VCLOCK, '200-дневната средна не се зареди. Пробвам пак след минута.'];
  else if (v.n != null) { B = ['wait', VCLOCK, `200-дневна средна: още няма. Договорът има ${v.n} борсови дни история, трябват 200.`]; whyB += whyC; }
  else { const px = v.live ? mark : v.px, d = v.live ? sdec() : v.dec;
    if (px == null) B = ['wait', VCLOCK, '200-дневна средна: чакам цената…'];
    else { const up = px >= v.sma; B = [up ? 'up' : 'dn', up ? '▲' : '▼', ` е ${up ? 'над' : 'под'} 200-дневната си средна: ${fmt(px, d)} срещу ${fmt(v.sma, d)} (${pct((px / v.sma - 1) * 100, 1)}).`, v.name];
      whyB += v.live ? whyC : ` Това е самият индекс по данни на FRED, последно затваряне ${bg(v.asof).slice(0, 5)}.`; } }
  const html = '<b class="vtag">Варчев</b>' + [[A, whyA], ...(C ? [C] : []), [B, whyB]].map(([r, why]) => `<div class="vr ${r[0]}"><i>${r[1]}</i><span>${r[3] ? `<b>${esc(r[3])}</b>` : ''}${esc(r[2])}<small>${esc(why)}</small></span></div>`).join('');
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.onclick = () => el.classList.toggle('more');   // on a phone the explanation opens with a tap
}
setInterval(vRules, 15000);
// AMS is switched off on any contract but bitcoin; pointing at it says why, at once (the browser's own tooltip takes over a second and falls off the edge when the side panel is closed)
let amsTipEl = null, amsTipT = 0;
function amsTip(b) {
  clearTimeout(amsTipT); if (!b) { if (amsTipEl) amsTipEl.hidden = true; return; }
  if (!amsTipEl) { amsTipEl = document.createElement('div'); amsTipEl.className = 'amstip'; amsTipEl.setAttribute('role', 'tooltip'); amsTipEl.id = 'amstip'; document.body.appendChild(amsTipEl); }
  amsTipEl.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg><div><b>Само за биткойн</b><span>AMS е твоята стратегия за BTC: стрелките, EMA линиите, WINDOW и SNS се смятат само там.</span><span>Тук е избран <i>${esc(symName())}</i></span></div>`;
  amsTipEl.hidden = false; b.setAttribute('aria-describedby', 'amstip');
  const r = b.getBoundingClientRect(), w = amsTipEl.offsetWidth, h = amsTipEl.offsetHeight, left = r.left - w - 10 >= 8;   // beside the menu when there is room, under the item on a phone
  amsTipEl.style.left = Math.max(8, left ? r.left - w - 10 : Math.min(r.left, innerWidth - w - 8)) + 'px'; amsTipEl.style.top = Math.max(8, Math.min(left ? r.top + (r.height - h) / 2 : r.bottom + 6, innerHeight - h - 8)) + 'px'; amsTipEl.dataset.side = left ? 'left' : 'under';
}
{ const tg = document.querySelector('#toolsmenu .tg[data-k=ams]'), off = () => tg.getAttribute('aria-disabled') === 'true';
  if (tg) { tg.addEventListener('pointerenter', e => { if (off() && e.pointerType !== 'touch') { clearTimeout(amsTipT); amsTipT = setTimeout(() => amsTip(tg), 200); } }); tg.addEventListener('pointerleave', () => amsTip(null)); tg.addEventListener('focus', () => { if (off() && tg.matches(':focus-visible')) amsTip(tg); }); tg.addEventListener('blur', () => amsTip(null));
    addEventListener('pointerdown', e => { if (amsTipEl && !amsTipEl.hidden && !tg.contains(e.target)) amsTip(null); }, true); addEventListener('scroll', () => amsTip(null), true); new MutationObserver(() => { const m = $('toolsmenu'); if (m.hidden) { amsTip(null); return; }
      if (matchMedia('(max-width:700px)').matches) { m.style.right = 'auto'; m.style.left = Math.min(0, innerWidth - 8 - m.offsetWidth - $('tools').getBoundingClientRect().left) + 'px'; } else m.style.left = m.style.right = '';   // on a phone the menu must not hang out of the screen
    }).observe($('toolsmenu'), { attributes: true, attributeFilter: ['hidden'] }); } }
// the panel beside the chart on another contract: no bot, no bitcoin macro or quant, only the levels that exist for it
function sideFor() {
  const ok = isBTC() ? null : (document.body.dataset.follow || '').split(' ').filter(k => ['ict', 'of', 'opt'].includes(k));
  for (const b of document.querySelectorAll('.ly')) b.hidden = !!ok && !ok.includes(b.dataset.l);
  if (document.body.classList.contains('panels')) return;   // a tab on top is open: it decides what shows
  const cur = (document.querySelector('.ly.on') || {}).dataset, want = (() => { try { return localStorage.getItem('ams_layer') || 'bot'; } catch (e) { return 'bot'; } })();
  if (ok) { if (!cur || !ok.includes(cur.l)) showLayer(ok.includes(want) ? want : ok[0], false); } else if (!cur || cur.l !== want) showLayer(want, false);
}
window.amsSideFor = sideFor;
// ---------- changing the contract: the chart, the header, the live stream, the drawings, the positions and the alerts go with it ----------
function symLabels() {
  document.body.dataset.sym = isBTC() ? 'btc' : 'other'; document.body.dataset.follow = isFx() ? 'ict' : 'of ict live whale' + (OPTU && OPTU.has(SYM) ? ' opt' : ''); document.documentElement.style.setProperty('--symname', JSON.stringify(symName()));
  for (const el of document.querySelectorAll('[data-symname]')) el.textContent = symName(); const bs = $('bsrc'); if (bs) bs.textContent = symSrc();
  const bt = $('btf'); if (bt) bt.textContent = CTF === '1d' ? '1D' : CTF;
  sideFor(); const vl = $('volhl'); if (vl) vl.textContent = isBTC() ? 'волатилност (90 дни)' : 'оборот за 24 часа';
  const tg = document.querySelector('#toolsmenu .tg[data-k=ams]'); if (tg) { tg.disabled = false; tg.title = ''; tg.setAttribute('aria-disabled', !btcFam()); tg.dataset.lock = window.T ? window.T('само BTC') : 'само BTC'; if (btcFam()) amsTip(null); }
  $('chart').setAttribute('aria-label', `Графика ${symName()} ${CTF}`);
}
async function setSym(sym) {
  if (!/^[A-Z0-9]{3,24}$/.test(sym || '') || sym === SYM) return; try { await symbols(); } catch (e) {}
  SYM = sym; try { localStorage.setItem('ams_sym', sym); } catch (e) {}
  candles.priceScale().applyOptions({ autoScale: true });   // like TradingView: a new symbol always starts with the automatic price scale (a scale dragged on BTC would hide ETH's candles)
  userMoved = false; firstDraw = true; forming = null; mark = prevMark = null; liveAt = liveAt && Date.now(); $('px').textContent = '…'; delete $('px').dataset.v;
  setPriceFmt(); symLabels(); vRules(); if (optOn && optOn !== optShown()) optBlank(); applyStrat(); delete VS.of; delete VS.ict; delete VS.opt; ictS = null; renderFactors(); renderZones(); dispatchEvent(new CustomEvent('ams-sym', { detail: sym }));
  for (const id of ['chg', 'fund', 'oi']) if (!isBTC()) $(id).textContent = '…';
  try { if (needAlt()) await loadAlt(); } catch (e) { $('px').textContent = 'няма данни'; return; } if (sym !== SYM) return;
  drawCurrent(); linesKey = ''; try { setLines(); } catch (e) {} drawOv(); tickPrice(); tickLive();
  if (isBTC()) { try { recompute(); } catch (e) {} tickCtx(); } else loadHead().catch(() => {});
}
async function tickCtx() { loadHead().catch(() => {}); try { await loadContext(); } catch (e) { $('f-of').innerHTML = `<p class="err">Пазарните данни не се заредиха (${esc(e.message)}). Пробвам пак след минута.</p>`; } }
symLabels(); if (!isBTC()) symbols().then(() => { setPriceFmt(); symLabels(); linesKey = ''; vRules(); }).catch(() => {});
(async () => { startStream(); await tickPrice(); await tickBot(); await tickCtx(); tickMacro(); setInterval(tickMacro, 3600e3); setInterval(tickPrice, 5000); setInterval(tickBot, 30000); setInterval(tickCtx, 60000); })();
}
