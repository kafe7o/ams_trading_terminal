// AMS терминал - дневник: всеки сигнал на бота (и всяка твоя позиция от „+ Лонг/Шорт“) с вход, стоп и цел,
// и кое е ударено първо. Пази се във файла journal.json в папката на терминала.
{
const $ = id => document.getElementById(id);
const A = () => window.ams, f = (n, d = 0) => A().fmt(n, d);
const H4 = 4 * 3600e3, HOLD = 42;   // a setup is followed for 42 four-hour candles = 7 days
const bg = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return `${p.day}.${p.month} ${p.hour}:${p.minute}`; };
let STORED = [], loaded = false, lastSaved = '';
const local = /localhost|127\.0\.0\.1/.test(location.hostname);   // on the website there is no server: the journal is kept in this browser

// first of stop / target after the entry candle (both in one candle = stop, the careful way)
function outcome(X, i, side, sl, tp) {
  const long = side === 'long';
  for (let j = i + 1; j < Math.min(X.length, i + 1 + HOLD); j++) {
    const hs = long ? X[j].l <= sl : X[j].h >= sl, ht = long ? X[j].h >= tp : X[j].l <= tp;
    if (hs) return { k: 'stop', at: X[j].t + H4 }; if (ht) return { k: 'target', at: X[j].t + H4 };
  }
  return { k: X.length - 1 - i >= HOLD ? 'none' : 'open' };
}

function build() {
  const b = A().bot, CFG = A().CFG; if (!b || !b.res) return [];
  const X = b.res.bars, idx = new Map(X.map((x, i) => [x.t, i])), out = [];
  const trades = new Map(b.res.trades.concat(b.res.pos ? [b.res.pos] : []).map(t => [t.entryT, t]));
  X.forEach((x, i) => {
    if (!x.signal || x.signal.skipped === 'преди началото') return;
    const side = x.signal.sig, a = x.atr;
    const sd = Math.min(Math.max((side === 'short' ? x.ext - x.c : x.c - x.ext) + CFG.structBuf * a, 0.5 * a), 4 * a), dist = Math.max(CFG.atrMult * a, sd);   // the bot's stop rule
    const sl = side === 'short' ? x.c + dist : x.c - dist, tp = side === 'short' ? x.c - 2 * dist : x.c + 2 * dist, ct = x.t + H4;
    const tr = trades.get(ct), o = outcome(X, i, side, sl, tp);
    out.push({ key: `bot|${side}|${ct}`, src: 'бот', side, t: ct, e: Math.round(x.c), sl: Math.round(sl), tp: Math.round(tp), res: o.k, at: o.at || null,
      bot: x.signal.skipped ? 'пропусна: ' + x.signal.skipped : tr && tr.exitT ? `взе: ${tr.why === 'SL' ? 'стоп' : tr.why === 'exit' ? 'изход по сигнал' : 'петък'} ${tr.pnl > 0 ? '+' : ''}${f(tr.pnl)} $` : 'взе: още е в сделката' });
  });
  let P = []; try { P = JSON.parse(localStorage.getItem('ams_pos') || '[]'); } catch {}
  for (const p of P) {   // your own positions placed with + Лонг / + Шорт
    const i = idx.get(p.t); if (i == null) continue;
    const o = outcome(X, i, p.side, p.sl, p.tp);
    out.push({ key: `ти|${p.id}`, src: 'ти', side: p.side, t: p.t + H4, e: p.e, sl: p.sl, tp: p.tp, res: o.k, at: o.at || null, bot: '' });
  }
  return out;
}

async function load() { try { if (local) { const r = await fetch('journal.json', { cache: 'no-store' }); STORED = r.ok ? await r.json() : []; } else STORED = JSON.parse(localStorage.getItem('ams_journal') || '[]'); } catch { STORED = []; } loaded = true; }
async function save(list) {
  const body = JSON.stringify(list); if (body === lastSaved) return;
  if (!local) { try { localStorage.setItem('ams_journal', body); lastSaved = body; } catch {} return; }
  try { const r = await fetch('journal', { method: 'POST', headers: { 'content-type': 'application/json' }, body }); if (r.ok) lastSaved = body; else $('jnote').textContent = 'Дневникът се вижда, но не се записва във файл: рестартирай терминала (START_TERMINAL.bat).'; }
  catch { /* opened as a file, not through the server */ }
}

const RES = { target: ['Цел ✓', 'L'], stop: ['Стоп ✗', 'S'], open: ['отворена', 'M'], none: ['нито едно за 7 дни', 'M'] };
async function render() {
  if (!$('journal') || !A() || !A().bot || !A().bot.res) return;
  if (!loaded) await load();
  const now = build(), seen = new Set(now.map(e => e.key)), first = new Map(STORED.map(e => [e.key, e.saved]));
  const merged = [...now.map(e => ({ ...e, saved: first.get(e.key) || Date.now() })), ...STORED.filter(e => !seen.has(e.key))].sort((a, b) => b.t - a.t);
  save(merged);
  const done = merged.filter(e => e.res === 'target' || e.res === 'stop'), last = done.slice(0, 30), nT = last.filter(e => e.res === 'target').length;
  $('jsum').textContent = done.length ? `Последните ${last.length} приключили: цел ${nT}, стоп ${last.length - nT}. Цел = 2 пъти разстоянието до стопа, следи се 7 дни.` : '';
  $('journal').innerHTML = '<tr><th>Кога</th><th>Посока</th><th class="r">Вход · стоп · цел</th><th>Резултат</th></tr>'
    + merged.slice(0, 40).map(e => { const [rt, rc] = RES[e.res] || ['–', 'M'];
      return `<tr${e.bot.startsWith('пропусна') ? ' class="skip"' : ''} title="${A().esc(e.bot || 'твоя позиция')}${e.at ? ' · ударено ' + bg(e.at) : ''}"><td class="M">${bg(e.t)}<small>${e.src}</small></td><td class="${e.side === 'short' ? 'S' : 'L'}">${e.side === 'short' ? 'ШОРТ' : 'ЛОНГ'}</td><td class="r">${f(e.e)}<small>${f(e.sl)} · ${f(e.tp)}</small></td><td class="${rc}">${rt}<small>${A().esc(e.bot)}</small></td></tr>`; }).join('');
}
window.addEventListener('amsbot', render);
setInterval(render, 60e3);   // your own positions and still-open setups update without waiting for a new candle
}
