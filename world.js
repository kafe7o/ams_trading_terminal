// AMS терминал - таб „Свят“: борсови активи на живо (токенизираните договори в Binance)
// и силните новини за седмицата по валути (ForexFactory). Картата на долара (дневни курсове на ЕЦБ) е махната: не беше на живо.
{
const root = document.querySelector('.layer[data-l="world"]');
if (root) {
  const $ = id => document.getElementById(id), local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const bn = p => fetch(local ? '/p/fapi' + p : 'https://fapi.binance.com' + p).then(r => { if (!r.ok) throw new Error('Binance ' + r.status); return r.json(); });
  const num = (v, d = 1) => v.toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d }), pct = (v, d = 1) => (v >= 0 ? '+' : '−') + num(Math.abs(v), d) + '%';
  const land = (() => { try { const f = new Intl.DisplayNames([window.amsLang === 'en' ? 'en' : 'bg'], { type: 'region' }); return (a, n) => { try { return a ? f.of(a) : n; } catch (e) { return n; } }; } catch (e) { return (a, n) => n; } })();

  // ---------- live board
  const G = [['Индекси', [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100']]], ['Метали', [['XAU', 'Злато'], ['XAG', 'Сребро'], ['XPT', 'Платина'], ['COPPER', 'Мед']]], ['Енергия', [['CL', 'Петрол WTI']]],
    ['Акции', [['NVDA', 'Nvidia'], ['TSLA', 'Tesla'], ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['AMZN', 'Amazon'], ['GOOGL', 'Google'], ['META', 'Meta'], ['AMD', 'AMD'], ['MSTR', 'Strategy'], ['COIN', 'Coinbase'], ['HOOD', 'Robinhood'], ['PLTR', 'Palantir']]]];
  const TK = new Map();
  async function loadBoard() {
    try { const m = new Map((window.amsTickers ? await window.amsTickers(bn) : await bn('/fapi/v1/ticker/24hr')).map(x => [x.symbol, x])); let html = '', n = 0;
      for (const [g, list] of G) { const rows = list.map(([s, name]) => { const x = m.get(s + 'USDT'); if (!x) return ''; n++; const c = +x.priceChangePercent, p = +x.lastPrice;
          TK.set(s + 'USDT', [name, x]); return `<div class="wb ${c >= 0 ? 'L' : 'S'}" data-s="${s}USDT" title="най-високо ${(+x.highPrice).toLocaleString('bg-BG')} · най-ниско ${(+x.lowPrice).toLocaleString('bg-BG')} за 24 ч"><span>${name}</span><b>${p.toLocaleString('bg-BG', { maximumFractionDigits: p < 10 ? 3 : 2 })}</b><em>${pct(c, 2)}</em><i style="width:${Math.min(100, Math.abs(c) * 20)}%"></i></div>`; }).join('');
        if (rows) html += `<div class="wg"><h3>${g}</h3><div class="wbs">${rows}</div></div>`; }
      $('wboard').innerHTML = n ? html : '<p class="err">Binance не върна борсовите договори.</p>'; } catch (e) { if (!$('wboard').querySelector('.wb')) $('wboard').innerHTML = `<p class="err">Таблото не се зареди (${e.message || e}). Опитвам пак.</p>`; }
  }

  // ---------- the strong news of the week by currency (ForexFactory); the daily ECB dollar map was removed: it was not live
  let EV = [];
  const dt = t => { const d = new Date(t); return ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' · ' + d.toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' }); };
  function drawEv() { const now = Date.now(), up = EV.filter(e => e.t > now - 3600e3).sort((a, b) => a.t - b.t);
    $('wevlist').innerHTML = up.length ? up.map(e => `<div class="wer${e.t < now ? ' past' : ''}"><b>${e.cur}</b><span class="wt2">${dt(e.t)}</span><span class="wn"></span><em>${e.forecast ? 'прогноза ' + e.forecast : ''}${e.previous ? (e.forecast ? ' · ' : '') + 'преди ' + e.previous : ''}</em></div>`).join('') : '<p class="note" style="display:block">Няма останали силни новини за тази седмица.</p>';
    $('wevlist').querySelectorAll('.wn').forEach((el, i) => { el.textContent = up[i].title; }); }
  async function loadSlow() {
    try { const j = await fetch('/news', { cache: 'no-store' }).then(r => r.json()); EV = j.world || []; } catch (e) { /* the list says nothing new */ }
    drawEv();
  }
  // a click on an asset of the board opens its details
  document.addEventListener('click', e => { if (e.target.closest('.ddlg')) return; const t = e.target.closest('.wb[data-s]'); if (t && window.amsAsset) { const v = TK.get(t.dataset.s); if (v) window.amsAsset(t.dataset.s, v[0], v[1]); } });
  let started = false; const shown = () => window.amsShown ? window.amsShown('world') : root.classList.contains('on'), tick = () => { if (!shown() || document.hidden) return; if (!started) { started = true; loadSlow(); setInterval(() => { if (shown()) loadSlow(); }, 1800e3); } loadBoard(); };
  new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); addEventListener('ams-view', tick); setInterval(tick, 20e3); tick();
  let down = false; root.addEventListener('pointerdown', () => { down = true; }); addEventListener('pointerup', () => setTimeout(() => { down = false; }, 80));   // every second while the live stream runs; not in the middle of a click
  setInterval(() => { if (!down && started && window.amsStreamLive && window.amsStreamLive() && shown() && !document.hidden) loadBoard(); }, 1000);
}
}
