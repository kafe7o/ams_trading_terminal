// AMS терминал - команден ред (Ctrl+K или /): пишеш няколко букви и отиваш където искаш, като в Блумбърг.
{
const d = document.createElement('dialog'); d.className = 'ndlg cmdk';
d.innerHTML = '<input id="cmdin" type="text" placeholder="Напиши команда: китове, GEX, 1h, аларми…" autocomplete="off" spellcheck="false" aria-label="Команда"><div class="cmdlist" id="cmdlist" role="listbox"></div><div class="cmdfoot"><span>↑↓ избор</span><span>Enter отваря</span><span>Esc затваря</span></div>';
document.body.appendChild(d);
const input = d.querySelector('#cmdin'), list = d.querySelector('#cmdlist'); let items = [], sel = 0;
const ALIAS = { live: 'book книга стени heatmap', bot: 'бот правила rules', ict: 'fvg зони', of: 'funding orderflow', whale: 'whale кит tracker големи', opt: 'gex gamma гама vanna skew options iv surface повърхност', vol: 'vol dvol volatility ранг', macro: 'eco news новини календар fed', mkt: 'heat карта корелации сравнение пазар', world: 'map world wei карта долар валути акции злато петрол sp500 nasdaq', quant: 'монте карло идея', chart: 'chart графика свещи', my: 'мое табло dashboard закачени' };
function build() {
  const out = [], tx = el => (el.querySelector('span,b') || el).textContent.trim();
  for (const t of document.querySelectorAll('.wt')) out.push({ g: 'Таб', n: tx(t), k: ALIAS[t.dataset.w] || '', run: () => t.click() });
  if (window.amsTF) for (const t of window.amsTF.all) out.push({ g: 'Графика', n: 'Таймфрейм ' + window.amsTF.short(t) + ' (' + window.amsTF.name(t) + ')', k: 'tf ' + t, run: () => { document.querySelector('.wt[data-w=chart]').click(); window.amsTF.go(t); } });
  for (const b of document.querySelectorAll('#toolsmenu .tg')) out.push({ g: 'Инструмент', n: (b.classList.contains('on') ? 'Изключи: ' : 'Включи: ') + tx(b), k: 'слой layer', run: () => { document.querySelector('.wt[data-w=chart]').click(); b.click(); } });
  const menu = a => () => { const b = document.querySelector('#bmenu [data-a="' + a + '"]'); if (b) b.click(); };
  if (window.amsInd) out.push({ g: 'Графика', n: 'Индикатори', k: 'indicator rsi macd ema sma bollinger', run: () => { document.querySelector('.wt[data-w=chart]').click(); window.amsInd.open(); } });
  out.push({ g: 'Терминал', n: 'Аларми', k: 'alert alarm известия', run: menu('alerts') }, { g: 'Терминал', n: 'Настройки', k: 'settings режим варчев', run: menu('set') }, { g: 'Терминал', n: 'Акаунт', k: 'account профил', run: menu('acct') });
  const o = document.getElementById('bout'); if (o && !o.hidden) out.push({ g: 'Терминал', n: o.textContent.trim(), k: 'logout login', run: () => o.click() });
  return out;
}
function render() {
  const q = input.value.trim().toLowerCase(), all = build();
  items = !q ? all : all.map(x => { const n = x.n.toLowerCase(), k = (x.k + ' ' + x.g).toLowerCase(); return { x, s: n.startsWith(q) ? 0 : n.includes(q) ? 1 : k.split(' ').some(w => w.startsWith(q)) ? 2 : k.includes(q) ? 3 : 9 }; }).filter(r => r.s < 9).sort((a, b) => a.s - b.s).map(r => r.x);
  sel = Math.max(0, Math.min(sel, items.length - 1));
  list.innerHTML = items.length ? items.map((x, i) => `<button type="button" role="option" class="cmdi${i === sel ? ' on' : ''}" data-i="${i}" aria-selected="${i === sel}"><span>${x.g}</span><b></b></button>`).join('') : '<p class="cmdnone">Няма такава команда.</p>';
  list.querySelectorAll('.cmdi').forEach((b, i) => { b.querySelector('b').textContent = items[i].n; }); const on = list.querySelector('.cmdi.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
const run = i => { const x = items[i]; if (!x) return; d.close(); x.run(); };
const open = () => { if (d.open) return; input.value = ''; sel = 0; d.showModal(); render(); input.focus(); };
input.addEventListener('input', () => { sel = 0; render(); });
input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); } else if (e.key === 'Enter') { e.preventDefault(); run(sel); } });
list.addEventListener('click', e => { const b = e.target.closest('.cmdi'); if (b) run(+b.dataset.i); });
d.addEventListener('click', e => { if (e.target === d) d.close(); });
document.addEventListener('keydown', e => { const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target || {}).isContentEditable;
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) { e.preventDefault(); e.stopPropagation(); open(); }   /* e.code: on the Bulgarian layout the same key gives a Cyrillic letter and the browser took the shortcut */ else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); } });
document.addEventListener('click', e => { if (e.target.closest('#cmdbtn')) open(); });
window.amsCmd = { open };
}
