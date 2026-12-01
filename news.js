// AMS терминал - новини: силните икономически новини за долара тази седмица (ForexFactory) и последните крипто новини (CoinDesk).
// Идват от сървъра: на компютъра от START_TERMINAL.bat, на сайта от облачния сървър.
{
const $ = id => document.getElementById(id);
const local = /localhost|127\.0\.0\.1/.test(location.hostname), base = local ? '' : window.AMS_CLOUD || null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BG = [   // the usual market movers, in Bulgarian; anything else stays as ForexFactory writes it
  [/^Non-Farm Employment Change/i, 'Нови работни места (NFP)'], [/^Unemployment Rate/i, 'Безработица'], [/^Unemployment Claims/i, 'Молби за помощи при безработица'],
  [/^Average Hourly Earnings m\/m/i, 'Заплата на час (м/м)'], [/^Core CPI m\/m/i, 'Базова инфлация CPI (м/м)'], [/^CPI m\/m/i, 'Инфлация CPI (м/м)'], [/^CPI y\/y/i, 'Инфлация CPI (г/г)'],
  [/^Core PPI m\/m/i, 'Базови цени на производител PPI (м/м)'], [/^PPI m\/m/i, 'Цени на производител PPI (м/м)'], [/^Core PCE Price Index m\/m/i, 'Базова инфлация PCE (м/м)'],
  [/^Federal Funds Rate/i, 'Решение за лихвата на Фед'], [/^FOMC Statement/i, 'Изявление на Фед (FOMC)'], [/^FOMC Press Conference/i, 'Пресконференция на Фед'], [/^FOMC Meeting Minutes/i, 'Протокол от заседанието на Фед'],
  [/^Fed Chair .* Speaks/i, 'Говори председателят на Фед'], [/^ISM Manufacturing PMI/i, 'ISM производство'], [/^ISM Services PMI/i, 'ISM услуги'], [/^Core Retail Sales m\/m/i, 'Базови продажби на дребно'],
  [/^Retail Sales m\/m/i, 'Продажби на дребно'], [/^Advance GDP q\/q/i, 'БВП (първа оценка)'], [/^Prelim GDP q\/q/i, 'БВП (втора оценка)'], [/^Final GDP q\/q/i, 'БВП (окончателно)'],
  [/^JOLTS Job Openings/i, 'Свободни работни места (JOLTS)'], [/^ADP Non-Farm Employment Change/i, 'Работни места ADP'], [/^Prelim UoM Consumer Sentiment/i, 'Потребителски нагласи (Мичиган)'],
];
const bgTitle = t => (BG.find(([r]) => r.test(t)) || [, t])[1];
const day = t => new Date(t).toLocaleDateString('bg-BG', { timeZone: 'Europe/Sofia', weekday: 'short', day: '2-digit', month: '2-digit' });
const hm = t => new Date(t).toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit' });
const left = ms => { const m = Math.round(ms / 60e3); return m < 60 ? `след ${m} мин` : m < 1440 ? `след ${Math.floor(m / 60)} ч ${m % 60} мин` : `след ${Math.floor(m / 1440)} д ${Math.floor(m % 1440 / 60)} ч`; };
const ago = ms => { const m = Math.round(ms / 60e3); return m < 60 ? `преди ${m} мин` : m < 1440 ? `преди ${Math.floor(m / 60)} ч` : `преди ${Math.floor(m / 1440)} д`; };
let N = null;

function render() {
  if (!$('cal')) return;
  if (base == null) { $('cal').innerHTML = '<p class="note">Новините идват през сървъра (START_TERMINAL.bat или облачния).</p>'; return; }
  if (!N) { $('cal').innerHTML = '<span class="skel">Зареждане…</span>'; return; }
  if (N.down) { $('cal').innerHTML = '<p class="note">Новините не се заредиха от сървъра. Пробвам пак след 5 минути.</p>'; $('news').innerHTML = ''; return; }
  const now = Date.now(), cal = N.cal.filter(e => e.t > now - 12 * 3600e3).sort((a, b) => a.t - b.t), next = cal.find(e => e.t > now && e.impact === 'High');
  $('cal').innerHTML = (next ? `<p class="nnext ${next.t - now < 2 * 3600e3 ? 'soon' : ''}"><b>Следваща силна новина:</b> ${esc(bgTitle(next.title))} · ${day(next.t)} ${hm(next.t)} · <b>${left(next.t - now)}</b></p>` : '<p class="note">Тази седмица няма още силни новини за долара.</p>')
    + (cal.length ? '<div class="ncal">' + cal.map(e => { const past = e.t <= now;
      return `<div class="ne${past ? ' past' : ''}${e.impact === 'High' ? ' hi' : ''}" title="${esc(e.title)}"><i class="imp" aria-label="${e.impact === 'High' ? 'силна' : 'средна'} новина"></i><span class="nt">${day(e.t)} ${hm(e.t)}</span><span class="nn">${esc(bgTitle(e.title))}</span><span class="nf">${e.forecast ? 'прогноза ' + esc(e.forecast) : ''}${e.previous ? (e.forecast ? ' · ' : '') + 'преди ' + esc(e.previous) : ''}</span><span class="nl">${past ? 'мина' : left(e.t - now)}</span></div>`; }).join('') + '</div>' : '');
  $('news').innerHTML = N.news.length ? '<h3 class="nh">Последни крипто новини · CoinDesk</h3>' + N.news.slice(0, 8).map(n => `<a class="nw" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><span>${esc(n.title)}</span><small>${isFinite(n.t) ? ago(now - n.t) : ''}</small></a>`).join('') : '';
}
async function load() {
  if (base == null) return render();
  try {
    const r = await fetch(base + '/news', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status);
    N = await r.json();
    if (!N.cal.length && !local) {   // the website: if the cloud could not get the calendar, use the GitHub robot's copy
      try { const c = await fetch('data/cal.json', { cache: 'no-store' }); if (c.ok) N.cal = await c.json(); } catch (e) { /* no copy yet */ }
    }
  } catch (e) { if (!N || N.down) N = { cal: [], news: [], down: true }; }   /* keep the last list */
  render();
}
load(); setInterval(load, 5 * 60e3); setInterval(render, 30e3);
}
