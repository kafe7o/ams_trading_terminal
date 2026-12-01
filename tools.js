// AMS терминал - менюто „Инструменти“: слоевете на графиката на едно място, с брояч колко са включени.
{
const btn = document.getElementById('toolsbtn'), menu = document.getElementById('toolsmenu'), n = document.getElementById('toolsn');
if (btn && menu) {
  const count = () => { const k = menu.querySelectorAll('.tg.on').length; n.textContent = k || ''; menu.querySelectorAll('.tg').forEach(b => b.setAttribute('aria-checked', b.classList.contains('on'))); };
  const open = v => { menu.hidden = !v; btn.setAttribute('aria-expanded', v); if (v) count(); };
  btn.addEventListener('click', e => { e.stopPropagation(); open(menu.hidden); });
  menu.addEventListener('click', e => { e.stopPropagation(); setTimeout(count); });   // the toggle itself is handled in terminal.js
  document.addEventListener('click', () => open(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { open(false); btn.focus(); } });
  new MutationObserver(count).observe(menu, { subtree: true, attributes: true, attributeFilter: ['class'] });   // layer tabs switch the chart's layers too
  count();
}
}
