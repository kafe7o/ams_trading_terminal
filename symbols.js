// AMS терминал - прозорецът с инструментите: всички безсрочни договори в Binance фючърси (койни, акции, стоки).
// Избираш един и графиката, шапката, чертежите и алармите минават на него. Ботът и AMS остават само за биткойн.
{
const $ = id => document.getElementById(id), A = () => window.ams, FAV = 'ams_symfav';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', BNB: 'BNB', XRP: 'XRP', DOGE: 'Dogecoin', ADA: 'Cardano', AVAX: 'Avalanche', LINK: 'Chainlink', TON: 'Toncoin', SUI: 'Sui', LTC: 'Litecoin', PAXG: 'Злато (токен PAXG)',
  XAU: 'Злато', XAG: 'Сребро', XPT: 'Платина', XPD: 'Паладий', COPPER: 'Мед', CL: 'Петрол WTI', BZ: 'Петрол Brent', NG: 'Природен газ',
  SPY: 'S&P 500 (фонд SPY)', QQQ: 'Nasdaq 100 (фонд QQQ)', NVDA: 'Nvidia', TSLA: 'Tesla', AAPL: 'Apple', MSFT: 'Microsoft', AMZN: 'Amazon', GOOGL: 'Google', META: 'Meta', AMD: 'AMD', MSTR: 'Strategy', COIN: 'Coinbase', HOOD: 'Robinhood', PLTR: 'Palantir', NFLX: 'Netflix', INTC: 'Intel',
  EURUSD: 'Евро / долар', GBPUSD: 'Паунд / долар', USDJPY: 'Долар / йена', USDCHF: 'Долар / швейцарски франк', USDCAD: 'Долар / канадски долар', AUDUSD: 'Австралийски долар / долар', EURGBP: 'Евро / паунд', EURJPY: 'Евро / йена', EURCHF: 'Евро / швейцарски франк', EURCAD: 'Евро / канадски долар', EURAUD: 'Евро / австралийски долар', AUDJPY: 'Австралийски долар / йена', USDBRL: 'Долар / бразилски реал' };
const nm = x => NAMES[x[0]] || NAMES[x[1]] || '';
const KIND = { COIN: 'crypto', INDEX: 'crypto', EQUITY: 'us', HK_EQUITY: 'asia', KR_EQUITY: 'asia', CN_EQUITY: 'asia', COMMODITY: 'cmd', PREMARKET: 'pre', TW_EQUITY: 'asia', FX: 'fx', FXK: 'fx' };
const CATS = [['all', 'Всички'], ['fav', '★ Любими'], ['crypto', 'Крипто'], ['us', 'Акции САЩ'], ['asia', 'Акции Азия'], ['fx', 'Валути'], ['cmd', 'Стоки'], ['pre', 'Pre-IPO']];
const TAG = { crypto: 'крипто', us: 'акция', asia: 'акция', cmd: 'стока', pre: 'pre-IPO', fx: 'валута' };
let fav = (() => { try { const v = JSON.parse(localStorage.getItem(FAV) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } })();
let dlg = null, list = [], tick = new Map(), cat = 'all', q = '', hot = 0, shown = [], timer = 0;
const num = (v, d) => (+v).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
const vol = v => v >= 1e9 ? num(v / 1e9, 2) + ' млрд' : v >= 1e6 ? num(v / 1e6, 1) + ' млн' : num(v / 1e3, 0) + ' хил';
function rows() {
  const s = q.trim().toUpperCase(), sl = q.trim().toLowerCase(), cur = A().sym;
  shown = list.filter(x => (cat === 'all' || (cat === 'fav' ? fav.includes(x[0]) : KIND[x[3]] === cat)) && (!s || x[0].includes(s) || x[1].includes(s) || nm(x).toLowerCase().includes(sl) || (x[1] + '/' + x[2]).includes(s)))
    .map(x => ({ x, t: tick.get(x[0]) })).sort((a, b) => (s && (b.x[1] === s) - (a.x[1] === s)) || ((b.t ? +b.t.quoteVolume : 0) - (a.t ? +a.t.quoteVolume : 0)) || a.x[0].localeCompare(b.x[0])).slice(0, 300);
  hot = Math.max(0, Math.min(hot, shown.length - 1));
  $('symlist').innerHTML = shown.length ? shown.map(({ x, t }, i) => { const c = t ? +t.priceChangePercent : null, k = KIND[x[3]] || 'crypto';
    return `<div class="symrow${x[0] === cur ? ' cur' : ''}${i === hot ? ' hot' : ''}" role="option" aria-selected="${x[0] === cur}" data-s="${x[0]}"><button type="button" class="symfav${fav.includes(x[0]) ? ' on' : ''}" data-f="${x[0]}" aria-label="Любим" title="Любим">★</button>`
      + `<span class="symn"><b>${esc(x[1])}</b><i>${x[2] === 'USDT' ? '' : '/' + esc(x[2])}</i><small>${esc(nm(x))}</small></span><em class="symk">${TAG[k]}</em>`
      + `<span class="symp" data-p>${t ? num(t.lastPrice, x[4]) : '–'}</span><span class="symc ${c == null ? '' : c >= 0 ? 'L' : 'S'}" data-c>${c == null ? '–' : (c > 0 ? '+' : '') + num(c, 2) + '%'}</span><span class="symv" data-v>${t ? vol(+t.quoteVolume) : '–'}</span></div>`; }).join('')
    : `<p class="symnone">${cat === 'fav' && !s ? 'Още нямаш любими. Натисни звездичката до инструмент.' : 'Няма такъв инструмент в Binance фючърси.'}</p>`;
  $('symcount').textContent = `${shown.length}${shown.length === 300 ? '+' : ''} от ${list.length}`;
}
async function refresh(first) {
  try { const all = await window.amsTickers(A().bn); tick = new Map(all.map(x => [x.symbol, x])); } catch (e) { if (first) $('symcount').textContent = 'цените не се заредиха'; }
  if (first || !dlg.open) return rows();
  for (const el of $('symlist').children) { const s = el.dataset.s, t = s && tick.get(s), x = shown.find(r => r.x[0] === s); if (!t || !x) continue; const c = +t.priceChangePercent;   // only the numbers change, the list does not jump under the mouse
    el.querySelector('[data-p]').textContent = num(t.lastPrice, x.x[4]); const ce = el.querySelector('[data-c]'); ce.textContent = (c > 0 ? '+' : '') + num(c, 2) + '%'; ce.className = 'symc ' + (c >= 0 ? 'L' : 'S'); el.querySelector('[data-v]').textContent = vol(+t.quoteVolume); }
}
function pick(s) { dlg.close(); if (s && A()) A().setSym(s); }
function build() {
  dlg = document.createElement('dialog'); dlg.className = 'symdlg'; dlg.setAttribute('aria-label', 'Избор на инструмент');
  dlg.innerHTML = `<div class="symhead"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.3"/><path d="M10.2 10.2L14 14"/></svg><input id="symq" type="search" autocomplete="off" spellcheck="false" placeholder="Търси: BTC, злато, Nvidia, Tesla, петрол…" aria-label="Търси инструмент"><button type="button" class="symx" aria-label="Затвори">✕</button></div>`
    + `<div class="symcats" role="tablist">${CATS.map(([k, n]) => `<button type="button" role="tab" data-cat="${k}" class="${k === cat ? 'on' : ''}">${n}</button>`).join('')}</div>`
    + `<div class="symcols"><span></span><span>Инструмент</span><span></span><span>Цена</span><span>24 ч</span><span>Оборот 24 ч</span></div><div class="symlist" id="symlist" role="listbox" tabindex="-1"><p class="symnone">Зареждам инструментите…</p></div>`
    + `<div class="symfoot"><span id="symcount"></span><span>Binance фючърси · договорите следват цената на актива и се търгуват почти денонощно · ботът и AMS работят само на биткойн</span></div>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.symx')) return dlg.close();
    const f = e.target.closest('[data-f]'); if (f) { const s = f.dataset.f; fav = fav.includes(s) ? fav.filter(x => x !== s) : [...fav, s]; try { localStorage.setItem(FAV, JSON.stringify(fav)); } catch (e2) {} return rows(); }
    const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; hot = 0; dlg.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b === c)); rows(); $('symq').focus(); return; }
    const r = e.target.closest('.symrow'); if (r) pick(r.dataset.s); });
  dlg.addEventListener('input', e => { if (e.target.id === 'symq') { q = e.target.value; hot = 0; rows(); } });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hot = Math.max(0, Math.min(shown.length - 1, hot + (e.key === 'ArrowDown' ? 1 : -1))); const L = $('symlist'); [...L.children].forEach((el, i) => el.classList.toggle('hot', i === hot)); const el = L.children[hot]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && shown[hot]) { e.preventDefault(); pick(shown[hot].x[0]); } });
  dlg.addEventListener('close', () => clearInterval(timer));
}
async function open() {
  if (!A()) return; if (!dlg) build(); q = ''; hot = 0; $('symq').value = ''; dlg.showModal(); $('symq').focus();
  try { list = await A().symbols(); } catch (e) { $('symlist').innerHTML = '<p class="symnone">Списъкът с инструменти не се зареди. Провери връзката и опитай пак.</p>'; return; }
  await refresh(true); const i = shown.findIndex(r => r.x[0] === A().sym); if (i > 0) { hot = i; rows(); const el = $('symlist').children[i]; if (el) el.scrollIntoView({ block: 'center' }); }
  clearInterval(timer); timer = setInterval(() => refresh(false), 1500);
}
document.addEventListener('click', e => { if (e.target.closest('#symbtn')) open(); });
window.amsSymbols = { open };
}
