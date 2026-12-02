// AMS терминал - таб „Свят“: борсови активи на живо (токенизираните договори в Binance), карта на света по силата
// на валутите срещу долара (дневните курсове на ЕЦБ) и силните новини за седмицата по валути (ForexFactory).
{
const root = document.querySelector('.layer[data-l="world"]'), MAP = window.AMS_WORLD;
if (root && MAP) {
  const $ = id => document.getElementById(id), local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const bn = p => fetch(local ? '/p/fapi' + p : 'https://fapi.binance.com' + p).then(r => { if (!r.ok) throw new Error('Binance ' + r.status); return r.json(); });
  const num = (v, d = 1) => v.toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d }), pct = (v, d = 1) => (v >= 0 ? '+' : '−') + num(Math.abs(v), d) + '%';
  const land = (() => { try { const f = new Intl.DisplayNames(['bg'], { type: 'region' }); return (a, n) => { try { return a ? f.of(a) : n; } catch (e) { return n; } }; } catch (e) { return (a, n) => n; } })();

  // ---------- live board
  const G = [['Индекси', [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100']]], ['Метали', [['XAU', 'Злато'], ['XAG', 'Сребро'], ['XPT', 'Платина'], ['COPPER', 'Мед']]], ['Енергия', [['CL', 'Петрол WTI']]],
    ['Акции', [['NVDA', 'Nvidia'], ['TSLA', 'Tesla'], ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['AMZN', 'Amazon'], ['GOOGL', 'Google'], ['META', 'Meta'], ['AMD', 'AMD'], ['MSTR', 'Strategy'], ['COIN', 'Coinbase'], ['HOOD', 'Robinhood'], ['PLTR', 'Palantir']]]];
  async function loadBoard() {
    try { const m = new Map((await bn('/fapi/v1/ticker/24hr')).map(x => [x.symbol, x])); let html = '', n = 0;
      for (const [g, list] of G) { const rows = list.map(([s, name]) => { const x = m.get(s + 'USDT'); if (!x) return ''; n++; const c = +x.priceChangePercent, p = +x.lastPrice;
          return `<div class="wb ${c >= 0 ? 'L' : 'S'}" title="най-високо ${(+x.highPrice).toLocaleString('bg-BG')} · най-ниско ${(+x.lowPrice).toLocaleString('bg-BG')} за 24 ч"><span>${name}</span><b>${p.toLocaleString('bg-BG', { maximumFractionDigits: p < 10 ? 3 : 2 })}</b><em>${pct(c, 2)}</em><i style="width:${Math.min(100, Math.abs(c) * 20)}%"></i></div>`; }).join('');
        if (rows) html += `<div class="wg"><h3>${g}</h3><div class="wbs">${rows}</div></div>`; }
      $('wboard').innerHTML = n ? html : '<p class="err">Binance не върна борсовите договори.</p>'; } catch (e) { if (!$('wboard').querySelector('.wb')) $('wboard').innerHTML = `<p class="err">Таблото не се зареди (${e.message || e}). Опитвам пак.</p>`; }
  }

  // ---------- the dollar around the world
  const EUR = 'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' '), CUR = { US: 'USD', GB: 'GBP', JP: 'JPY', CN: 'CNY', CH: 'CHF', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', TR: 'TRY', IL: 'ILS', IN: 'INR', KR: 'KRW', ID: 'IDR', MY: 'MYR', PH: 'PHP', SG: 'SGD', TH: 'THB', HK: 'HKD', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', IS: 'ISK' };
  for (const a of EUR) CUR[a] = 'EUR'; const HOME = { USD: 'US', EUR: 'DE', GBP: 'GB', JPY: 'JP', AUD: 'AU', NZD: 'NZ', CAD: 'CA', CHF: 'CH', CNY: 'CN' };
  let FX = null, EV = [], back = 5; const SCALE = { 1: 0.7, 5: 1.5, 22: 3, 63: 6 };
  // + = the currency gained against the dollar over the period
  const move = cur => { if (!FX) return null; const a = FX[0].r, b = FX[Math.min(back, FX.length - 1)].r, usd = r => cur === 'EUR' ? r.USD : r.USD / r[cur]; if (cur === 'USD' || !a.USD || !b.USD || (cur !== 'EUR' && (!a[cur] || !b[cur]))) return null; return (usd(a) / usd(b) - 1) * 100; };
  const tone = (v, sc) => { const t = Math.max(-1, Math.min(1, v / sc)), al = 0.2 + Math.abs(t) * 0.7; return v >= 0 ? `rgba(14,203,129,${al})` : `rgba(246,70,93,${al})`; };
  function drawMap() {
    const svg = $('wmap'), sc = SCALE[back] || 2, curs = FX ? ['EUR', ...Object.keys(FX[0].r).filter(c => c !== 'USD')] : [], mv = new Map(curs.map(c => [c, move(c)]).filter(x => x[1] != null));
    const dollar = mv.size ? -[...mv.values()].reduce((s, v) => s + v, 0) / mv.size : null; if (dollar != null) mv.set('USD', dollar);
    let o = `<path d="${MAP.sphere}" class="wsea"/>`;
    for (const c of MAP.c) { const cur = CUR[c.a], v = cur ? mv.get(cur) : null; o += `<path d="${c.d}" class="wc${v == null ? '' : ' has'}" ${v == null ? '' : `style="fill:${tone(v, sc)}"`} data-a="${c.a}" data-n="${c.n.replace(/"/g, '')}"/>`; }
    const now = Date.now(), byCur = new Map(); for (const e of EV) if (e.t > now - 3600e3) { if (!byCur.has(e.cur)) byCur.set(e.cur, []); byCur.get(e.cur).push(e); }
    for (const [cur, list] of byCur) { const home = MAP.c.find(c => c.a === HOME[cur]); if (!home) continue; o += `<g class="wev" data-cur="${cur}"><circle cx="${home.c[0]}" cy="${home.c[1]}" r="9"/><text x="${home.c[0]}" y="${home.c[1] + 3.5}" text-anchor="middle">${list.length}</text></g>`; }
    svg.setAttribute('viewBox', `0 0 ${MAP.w} ${MAP.h}`); svg.innerHTML = o; svg._mv = mv; svg._ev = byCur;
    if (dollar != null) { const rank = [...mv].filter(x => x[0] !== 'USD').sort((a, b) => b[1] - a[1]), lab = { 1: 'за последния ден', 5: 'за седмицата', 22: 'за месеца', 63: 'за три месеца' }[back];
      $('wsum').innerHTML = `<div><span>Доларът ${lab}</span><b class="${dollar >= 0 ? 'S' : 'L'}">${pct(dollar, 2)}</b></div><div><span>Най-силна валута</span><b class="L">${rank[0][0]} ${pct(rank[0][1], 2)}</b></div><div><span>Най-слаба валута</span><b class="S">${rank.at(-1)[0]} ${pct(rank.at(-1)[1], 2)}</b></div><div><span>Курсове към</span><b>${FX[0].d.split('-').reverse().join('.')}</b></div>`;
      $('wsay').textContent = Math.abs(dollar) < sc * 0.12 ? 'Доларът почти не е мръднал срещу останалите валути.' : dollar > 0 ? 'Доларът поскъпва срещу повечето валути (повече червено по картата). Силният долар обикновено натиска BTC.' : 'Доларът поевтинява срещу повечето валути (повече зелено по картата). Слабият долар обикновено помага на BTC.'; }
  }
  const dt = t => { const d = new Date(t); return ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' · ' + d.toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' }); };
  function drawEv() { const now = Date.now(), up = EV.filter(e => e.t > now - 3600e3).sort((a, b) => a.t - b.t);
    $('wevlist').innerHTML = up.length ? up.map(e => `<div class="wer${e.t < now ? ' past' : ''}"><b>${e.cur}</b><span class="wt2">${dt(e.t)}</span><span class="wn"></span><em>${e.forecast ? 'прогноза ' + e.forecast : ''}${e.previous ? (e.forecast ? ' · ' : '') + 'преди ' + e.previous : ''}</em></div>`).join('') : '<p class="note" style="display:block">Няма останали силни новини за тази седмица.</p>';
    $('wevlist').querySelectorAll('.wn').forEach((el, i) => { el.textContent = up[i].title; }); }
  async function loadSlow() {
    try { const j = await fetch('/m/fx', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('ЕЦБ ' + r.status); return r.json(); }); FX = j.days; } catch (e) { $('wsay').textContent = 'Курсовете на ЕЦБ не се заредиха (' + (e.message || e) + ').'; }
    try { const j = await fetch('/news', { cache: 'no-store' }).then(r => r.json()); EV = j.world || []; } catch (e) { /* the map still shows the currencies */ }
    drawMap(); drawEv();
  }
  const tip = $('wtip'), wrap = $('wmapwrap');
  wrap.addEventListener('pointermove', e => { const svg = $('wmap'), el = e.target.closest('.wev') || e.target.closest('.wc'); if (!el) { tip.hidden = true; return; } const r = wrap.getBoundingClientRect(); let html;
    if (el.classList.contains('wev')) { const cur = el.dataset.cur, list = (svg._ev.get(cur) || []); html = `<b>${cur}: ${list.length} ${list.length === 1 ? 'силна новина' : 'силни новини'}</b>` + list.slice(0, 5).map(x => `<span>${dt(x.t)} · ${x.title.replace(/</g, '&lt;')}</span>`).join(''); }
    else { const a = el.dataset.a, cur = CUR[a], v = cur && svg._mv ? svg._mv.get(cur) : null; html = `<b>${land(a, el.dataset.n)}</b><span>${v == null ? 'няма курс в данните на ЕЦБ' : cur === 'USD' ? `доларът средно ${pct(v, 2)} срещу останалите` : `${cur} ${pct(v, 2)} срещу долара`}</span>`; }
    tip.innerHTML = html; tip.hidden = false; tip.style.left = Math.min(r.width - 250, Math.max(4, e.clientX - r.left + 14)) + 'px'; tip.style.top = Math.max(4, e.clientY - r.top - 10) + 'px'; });
  wrap.addEventListener('pointerleave', () => { tip.hidden = true; });
  root.addEventListener('click', e => { const b = e.target.closest('[data-wb]'); if (!b) return; back = +b.dataset.wb; root.querySelectorAll('[data-wb]').forEach(x => x.classList.toggle('on', x === b)); drawMap(); });
  let started = false; const shown = () => window.amsShown ? window.amsShown('world') : root.classList.contains('on'), tick = () => { if (!shown() || document.hidden) return; if (!started) { started = true; loadSlow(); setInterval(() => { if (shown()) loadSlow(); }, 1800e3); } loadBoard(); };
  new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); addEventListener('ams-view', tick); setInterval(tick, 20e3); tick();
}
}
