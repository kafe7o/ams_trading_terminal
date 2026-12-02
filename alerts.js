// AMS терминал - аларми: цена, голяма пазарна поръчка, смяна на присъдата на бота. Известие в страницата,
// звук и известие от браузъра. Работят, докато терминалът е отворен в браузъра (може и в заден таб).
{
const KEY = 'ams_alerts', $ = id => document.getElementById(id);
let A = { price: [], whale: 0, bot: false, sound: true }; try { A = Object.assign(A, JSON.parse(localStorage.getItem(KEY) || '{}')); if (!Array.isArray(A.price)) A.price = []; } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) {} };
const px = v => Math.round(v).toLocaleString('bg-BG'), usd = v => v >= 1e6 ? (v / 1e6).toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' млн $' : Math.round(v / 1e3) + ' хил $';
const price = () => { const m = window.ams && +window.ams.mark; return m > 0 ? m : null; };
const box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box);
let ac = null; const beep = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.55); } catch (e) {} };
function fire(title, body, cls) {
  const t = document.createElement('div'); t.className = 'toast ' + (cls || ''); t.innerHTML = '<b></b><span></span><button type="button" aria-label="Затвори">✕</button>'; t.querySelector('b').textContent = title; t.querySelector('span').textContent = body;
  t.querySelector('button').addEventListener('click', () => t.remove()); box.appendChild(t); setTimeout(() => t.remove(), 60e3); while (box.children.length > 5) box.firstChild.remove();
  if (A.sound) beep(); try { if (window.Notification && Notification.permission === 'granted') new Notification(title, { body, tag: title + body }); } catch (e) {}
}
// price levels: each fires once, when the price reaches it from the side it was on when it was added
setInterval(() => { const p = price(); if (!p || !A.price.length) return; const hit = A.price.filter(a => a.dir === 'up' ? p >= a.p : p <= a.p); if (!hit.length) return;
  A.price = A.price.filter(a => !hit.includes(a)); save(); for (const a of hit) fire('Цената стигна ' + px(a.p), 'BTC е на ' + px(p) + (a.dir === 'up' ? ' · мина нагоре' : ' · мина надолу'), a.dir === 'up' ? 'L' : 'S'); if ($('alprice')) render(); }, 2000);
addEventListener('ams-whale', e => { const x = e.detail; if (A.whale && x && x.u >= A.whale) fire((x.side === 'buy' ? 'Кит купува ' : 'Кит продава ') + usd(x.u), x.q.toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' BTC на ' + px(x.p), x.side === 'buy' ? 'L' : 'S'); });
{ const st = $('state'); let last = null; if (st) new MutationObserver(() => { const v = st.textContent.trim(); if (!v || /Зареждане/.test(v)) return; if (last != null && v !== last && A.bot) fire('Ботът: ' + v, 'преди беше: ' + last); last = v; }).observe(st, { childList: true, characterData: true, subtree: true }); }
let dlg = null;
function render() {
  const p = price(), perm = !window.Notification ? 'none' : Notification.permission;
  $('alprice').innerHTML = A.price.length ? A.price.slice().sort((a, b) => b.p - a.p).map(a => `<div class="alr"><b>${px(a.p)}</b><span>${a.dir === 'up' ? 'когато се качи дотам' : 'когато падне дотам'}${p ? ' · на ' + Math.abs((a.p / p - 1) * 100).toFixed(1).replace('.', ',') + '% от цената' : ''}</span><button type="button" data-del="${a.id}" aria-label="Махни">✕</button></div>`).join('') : '<p class="alnone">Няма зададени нива.</p>';
  $('alwhale').value = String(A.whale); $('albot').checked = !!A.bot; $('alsound').checked = !!A.sound;
  $('alperm').innerHTML = perm === 'granted' ? '<span class="ok">Известията от браузъра са разрешени.</span>' : perm === 'denied' ? '<span>Известията от браузъра са забранени за този сайт. Разрешават се от катинарчето до адреса.</span>' : perm === 'none' ? '<span>Този браузър няма известия. Остават звукът и съобщението в страницата.</span>' : '<button type="button" id="alask">Разреши известия от браузъра</button>';
}
function open() {
  if (dlg) return; dlg = document.createElement('dialog'); dlg.className = 'ndlg aldlg';
  dlg.innerHTML = `<div class="nd-h"><span class="imp" style="background:var(--acc)"></span><div><b>Аларми</b><small>работят, докато терминалът е отворен</small></div><button type="button" class="nd-x" aria-label="Затвори">✕</button></div>
    <h4>Цена</h4><form class="aladd" id="aladd"><input id="alin" type="text" inputmode="decimal" placeholder="напр. 61 500" autocomplete="off" aria-label="Цена за аларма"><button type="submit">Добави</button></form><div id="alprice"></div>
    <h4>Големи поръчки</h4><label class="alrow">Извести ме при пазарна поръчка<select id="alwhale"><option value="0">изключено</option><option value="1000000">над 1 млн $</option><option value="2000000">над 2 млн $</option><option value="5000000">над 5 млн $</option></select></label>
    <h4>Бот</h4><label class="alrow sw"><input type="checkbox" id="albot"> Когато присъдата на бота се смени</label>
    <h4>Как да те известя</h4><label class="alrow sw"><input type="checkbox" id="alsound"> Със звук</label><div class="alperm" id="alperm"></div>
    <p class="nd-note">Алармата за цена се пуска веднъж и се маха. За да работят, терминалът трябва да е отворен в браузъра, може и в заден таб.</p>`;
  document.body.appendChild(dlg); render();
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.nd-x')) return dlg.close(); const del = e.target.closest('[data-del]'); if (del) { A.price = A.price.filter(a => String(a.id) !== del.dataset.del); save(); render(); }
    if (e.target.closest('#alask')) Notification.requestPermission().then(render); });
  dlg.addEventListener('change', e => { if (e.target.id === 'alwhale') A.whale = +e.target.value; else if (e.target.id === 'albot') A.bot = e.target.checked; else if (e.target.id === 'alsound') { A.sound = e.target.checked; if (A.sound) beep(); } save(); });
  dlg.querySelector('#aladd').addEventListener('submit', e => { e.preventDefault(); const inp = $('alin'), v = +inp.value.replace(/\s/g, '').replace(',', '.'), p = price(); if (!(v > 0) || !p) { inp.focus(); return; }
    A.price.push({ id: Date.now(), p: v, dir: v >= p ? 'up' : 'down' }); save(); inp.value = ''; render(); });
  dlg.addEventListener('close', () => { dlg.remove(); dlg = null; }); dlg.showModal();
}
window.amsAlerts = { open, fire };
}
