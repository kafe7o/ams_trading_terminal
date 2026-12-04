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
const INFO = [   // what the release is and how bitcoin usually takes it (higher/lower = compared with the forecast)
  [/^Non-Farm Employment Change/i, 'Колко нови работни места са открити в САЩ за месеца (без селското стопанство). Най-силната новина за долара.', 'По-високо от прогнозата: силна икономика, Фед по-трудно сваля лихвите, доларът се качва и обикновено натиска BTC надолу. По-ниско: обратното, обикновено добре за BTC. Около 15:30 свещите са с големи фитили в двете посоки.'],
  [/^Unemployment Rate/i, 'Процентът безработни в САЩ. Излиза заедно с NFP.', 'По-висока безработица от прогнозата: по-слаба икономика, по-вероятно сваляне на лихвите, обикновено добре за BTC. По-ниска: обратното.'],
  [/^Average Hourly Earnings/i, 'Колко са се вдигнали заплатите за месеца. Заплатите бутат инфлацията.', 'По-висок ръст от прогнозата: повече инфлация, Фед по-строг, обикновено лошо за BTC. По-нисък: добре.'],
  [/CPI/i, 'Инфлацията в САЩ: колко са поскъпнали стоките и услугите. „Базова“ е без храна и енергия, нея гледа Фед.', 'По-висока от прогнозата: Фед по-трудно сваля лихвите, доларът се качва, обикновено лошо за BTC. По-ниска: обикновено добре. Една от най-силните новини.'],
  [/PPI/i, 'Цените на производител: какво плащат фирмите. Често предсказва следващата инфлация.', 'По-високи от прогнозата: обикновено лошо за BTC. По-ниски: добре. По-слаб ефект от CPI.'],
  [/PCE/i, 'Инфлацията, която Фед гледа най-много.', 'По-висока от прогнозата: лошо за BTC. По-ниска: добре.'],
  [/Federal Funds Rate|FOMC Statement/i, 'Решението на Фед за лихвата и изявлението към него.', 'Намаление или „по-мек“ тон от очакваното: добре за BTC. Вдигане или „по-строг“ тон: лошо. Движението често е рязко и в двете посоки, после се избира посока.'],
  [/FOMC Press Conference|Fed Chair/i, 'Председателят на Фед говори пред журналисти или пред Конгреса.', 'Важен е тонът: намеци за по-ниски лихви са добре за BTC, за по-високи или по-дълго високи лихви са лошо. Може да обърне движението от самото решение.'],
  [/FOMC Meeting Minutes/i, 'Протоколът от последното заседание на Фед.', 'Рядко движи силно. Ако показва, че Фед иска по-високи лихви, е лошо за BTC; ако е по-мек, е добре.'],
  [/ISM/i, 'Анкета сред фирмите за бизнеса им. Над 50 = растеж, под 50 = свиване.', 'Смесено. По-силно от прогнозата обикновено вдига долара и доходността, което леко натиска BTC. Много слабо число плаши пазарите.'],
  [/Retail Sales/i, 'Колко са похарчили хората в магазините за месеца.', 'По-силно от прогнозата: доларът се качва, обикновено леко лошо за BTC. По-слабо: леко добре.'],
  [/GDP/i, 'Ръстът на икономиката на САЩ за тримесечието.', 'Смесено. Много силен ръст значи по-високи лихви за по-дълго (леко лошо за BTC); много слаб плаши пазарите.'],
  [/JOLTS/i, 'Колко свободни работни места има в САЩ.', 'Повече от прогнозата: силен пазар на труда, обикновено леко лошо за BTC. По-малко: леко добре.'],
  [/Unemployment Claims/i, 'Колко хора са поискали помощ при безработица тази седмица.', 'Повече от прогнозата: пазарът на труда отслабва, обикновено добре за BTC. По-малко: леко лошо. Слаб ефект, освен при големи изненади.'],
  [/^ADP/i, 'Частните работни места от ADP, излиза два дни преди NFP.', 'Като NFP, но по-слабо: повече работни места обикновено натискат BTC, по-малко помагат.'],
  [/UoM|Consumer Sentiment|Inflation Expectations/i, 'Анкета как се чувстват хората и каква инфлация очакват.', 'По-високи очаквания за инфлация: лошо за BTC. Иначе обикновено слаб ефект.'],
];
const info = t => INFO.find(([r]) => r.test(t)) || [, 'Икономическа новина за САЩ.', 'Около нея цената може да се движи по-рязко от обикновено.'];
// the actual value comes from Myfxbook (via the server); match it to the ForexFactory event by time (±6 min) and by name
const ALIAS = [[/^non-farm employment change/, 'non farm payrolls'], [/^unemployment claims/, 'initial jobless claims'], [/^core cpi m\/m/, 'core inflation rate m/m'], [/^core cpi y\/y/, 'core inflation rate y/y'],
  [/^cpi m\/m/, 'inflation rate m/m'], [/^cpi y\/y/, 'inflation rate y/y'], [/^federal funds rate/, 'fed interest rate decision'], [/^advance gdp q\/q/, 'gdp growth rate q/q adv'], [/^prelim gdp q\/q/, 'gdp growth rate q/q 2nd est'],
  [/^final gdp q\/q/, 'gdp growth rate q/q final'], [/^adp non-farm employment change/, 'adp employment change'], [/^prelim uom consumer sentiment/, 'michigan consumer sentiment prel'], [/^prelim uom inflation expectations/, 'michigan inflation expectations prel']];
const tok = s => s.toLowerCase().replace(/\bmom\b/g, 'm/m').replace(/\byoy\b/g, 'y/y').replace(/\bqoq\b/g, 'q/q').replace(/[^a-z0-9/ ]/g, ' ').split(/\s+/).filter(Boolean);
function matchActual(e, act) {
  let n = e.title.toLowerCase(); for (const [r, a] of ALIAS) if (r.test(n)) { n = a; break; }
  const A = new Set(tok(n)); let best = null, bs = 0.34;
  for (const m of act) { if (Math.abs(m.t - e.t) > 6 * 60e3) continue; const B = new Set(tok(m.title)), k = [...A].filter(x => B.has(x)).length, sc = k / (A.size + B.size - k); if (sc > bs) { bs = sc; best = m; } }
  return best;
}
const num = s => { s = String(s || '').replace(/,/g, ''); const m = s.match(/-?\d+(\.\d+)?/); if (!m) return NaN; let v = +m[0]; if (/K\s*$/i.test(s)) v *= 1e3; if (/M\s*$/.test(s)) v *= 1e6; if (/B\s*$/.test(s)) v *= 1e9; return v; };
const HB = /Non-Farm|ADP|Average Hourly|CPI|PPI|PCE|JOLTS|Retail Sales/i, HG = /Unemployment Rate|Unemployment Claims/i;   // higher than forecast: usually bad / good for BTC
function verdict(e) {
  const a = num(e.actual), f = num(e.forecast || e.previous); if (!isFinite(a) || !isFinite(f)) return { c: '', t: '' };
  if (Math.abs(a - f) < 1e-9) return { c: 'eq', t: 'точно колкото ' + (e.forecast ? 'прогнозата' : 'предишната') };
  const hi = a > f, bad = HB.test(e.title) ? hi : HG.test(e.title) ? !hi : null;
  return { c: bad == null ? 'eq' : bad ? 'bad' : 'good', t: `${hi ? 'над' : 'под'} ${e.forecast ? 'прогнозата' : 'предишната'}${bad == null ? '' : bad ? ' · обикновено лошо за BTC' : ' · обикновено добре за BTC'}` };
}
const ffDay = t => { const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York' })); return ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][d.getMonth()] + d.getDate() + '.' + d.getFullYear(); };
const bgTitle = t => (BG.find(([r]) => r.test(t)) || [, t])[1];
const day = t => new Date(t).toLocaleDateString('bg-BG', { timeZone: 'Europe/Sofia', weekday: 'short', day: '2-digit', month: '2-digit' });
const hm = t => new Date(t).toLocaleTimeString('bg-BG', { timeZone: 'Europe/Sofia', hour: '2-digit', minute: '2-digit' });
const left = ms => { const m = Math.round(ms / 60e3); return m < 60 ? `след ${m} мин` : m < 1440 ? `след ${Math.floor(m / 60)} ч ${m % 60} мин` : `след ${Math.floor(m / 1440)} д ${Math.floor(m % 1440 / 60)} ч`; };
const ago = ms => { const m = Math.round(ms / 60e3); return m < 60 ? `преди ${m} мин` : m < 1440 ? `преди ${Math.floor(m / 60)} ч` : `преди ${Math.floor(m / 1440)} д`; };
let N = null;

let CAL = [];
function render() {
  if (!$('cal')) return;
  if (base == null) { $('cal').innerHTML = '<p class="note">Новините идват през сървъра (START_TERMINAL.bat или облачния).</p>'; return; }
  if (!N) { $('cal').innerHTML = '<span class="skel">Зареждане…</span>'; return; }
  if (N.down) { $('cal').innerHTML = '<p class="note">Новините не се заредиха от сървъра. Пробвам пак след 5 минути.</p>'; $('news').innerHTML = ''; return; }
  // a news item that has passed stays for the rest of its day and goes at 00:30 the next night (your local time)
  const gone = t => { const d = new Date(t); d.setHours(24, 30, 0, 0); return d.getTime(); };
  const now = Date.now(); CAL = N.cal.filter(e => now < gone(e.t)).sort((a, b) => a.t - b.t);
  const next = CAL.find(e => e.t > now && e.impact === 'High'), soon = next && next.t - now < 2 * 3600e3;
  $('cal').innerHTML = (next ? `<button type="button" class="nnext${soon ? ' soon' : ''}" data-i="${CAL.indexOf(next)}"><span>Следваща силна новина</span><b>${esc(bgTitle(next.title))}</b><em>${day(next.t)} · ${hm(next.t)} · ${left(next.t - now)}</em></button>` : '<p class="note">Тази седмица няма още силни новини за долара.</p>')
    + '<div class="ncal">' + CAL.map((e, i) => { const past = e.t <= now, hi = e.impact === 'High';
      return `<button type="button" class="ne${past ? ' past' : ''}${hi ? ' hi' : ''}" data-i="${i}"><span class="ntop"><i class="imp" title="${hi ? 'силна' : 'средна'} новина"></i><span class="nt">${day(e.t)} · ${hm(e.t)}</span><span class="nl">${past ? 'мина' : left(e.t - now)}</span></span><span class="nn">${esc(bgTitle(e.title))}</span>${e.actual || e.forecast || e.previous ? `<span class="nf">${[e.actual ? `реално <b class="act ${verdict(e).c}">${esc(e.actual)}</b>` : '', e.forecast ? 'прогноза <b>' + esc(e.forecast) + '</b>' : '', e.previous ? 'преди <b>' + esc(e.previous) + '</b>' : ''].filter(Boolean).join(' · ')}</span>` : ''}</button>`; }).join('') + '</div>';
  $('news').innerHTML = N.news.length ? '<h3 class="nh">Крипто новини · CoinDesk</h3><div class="nws">' + N.news.slice(0, 8).map(n => `<a class="nw" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><span>${esc(n.title)}</span><small>${isFinite(n.t) ? ago(now - n.t) : ''} <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2L3 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></small></a>`).join('') + '</div>' : '';
}
// the small window with what the release is
const dlg = document.createElement('dialog'); dlg.className = 'ndlg'; document.body.appendChild(dlg);
function openInfo(e) {
  const [, what, btc] = info(e.title), now = Date.now(), past = e.t <= now, hi = e.impact === 'High';
  dlg.innerHTML = `<div class="nd-h"><i class="imp${hi ? ' hi' : ''}"></i><div><b>${esc(bgTitle(e.title))}</b><small>${esc(e.title)} · САЩ · ${hi ? 'силна' : 'средна'} новина</small></div><button type="button" class="nd-x" aria-label="Затвори">✕</button></div>
    <div class="nd-when"><span>${day(e.t)} · ${hm(e.t)} ч.</span><b class="${past ? '' : 'L'}">${past ? 'мина' : left(e.t - now)}</b></div>
    <div class="nd-nums"><div class="nd-act ${e.actual ? verdict(e).c : ''}"><span>Реално</span><b>${esc(e.actual || '–')}</b></div><div><span>Прогноза</span><b>${esc(e.forecast || '–')}</b></div><div><span>Предишна</span><b>${esc(e.previous || '–')}</b></div></div>
    <p class="nd-v ${e.actual ? verdict(e).c : ''}">${e.actual ? verdict(e).t || 'излезе' : past ? 'Реалното число още не е публикувано тук; проверявам на 5 минути.' : 'Реалното число ще се появи тук няколко минути след ' + hm(e.t) + '.'}</p>
    <h4>Какво е</h4><p>${what}</p><h4>Как реагира BTC обикновено</h4><p>${btc}</p>
    <p class="nd-note">Това е обичайната посока, не правило: ако пазарът е очаквал изненадата, реакцията може да е обратна.</p>
    <a class="nd-link" href="https://www.forexfactory.com/calendar?day=${ffDay(e.t)}" target="_blank" rel="noopener noreferrer">Виж деня във ForexFactory ↗</a>`;
  dlg.showModal(); dlg.querySelector('.nd-x').focus();
}
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.nd-x')) dlg.close(); });
document.addEventListener('click', e => { const b = e.target.closest('#sec-news [data-i]'); if (b && CAL[+b.dataset.i]) openInfo(CAL[+b.dataset.i]); });
async function load() {
  if (base == null) return render();
  try {
    const r = await fetch(base + '/news', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status);
    N = await r.json();
    const mergeAct = () => { for (const e of N.cal) { const m = matchActual(e, N.act || []); if (m) e.actual = m.actual; } };
    if (!N.cal.length && !local) {   // the website: if the cloud could not get the calendar, use the GitHub robot's copy
      try { const c = await fetch('data/cal.json', { cache: 'no-store' }); if (c.ok) N.cal = await c.json(); } catch (e) { /* no copy yet */ }
    }
    mergeAct();
  } catch (e) { if (!N || N.down) N = { cal: [], news: [], down: true }; }   /* keep the last list */
  render();
}
load(); setInterval(load, 5 * 60e3); setInterval(render, 30e3);
}
