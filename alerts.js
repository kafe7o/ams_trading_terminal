// AMS терминал - аларми: цена, голяма пазарна поръчка, смяна на присъдата на бота. Известие в страницата,
// звук и известие от браузъра. Работят, докато терминалът е отворен в браузъра (може и в заден таб).
{
const KEY = 'ams_alerts', $ = id => document.getElementById(id);
let A = { price: [], whale: 0, bot: false, sound: true, snd: 'beep', vol: 0.6 }; try { A = Object.assign(A, JSON.parse(localStorage.getItem(KEY) || '{}')); if (!Array.isArray(A.price)) A.price = []; } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(A)); } catch (e) {} if (window.amsSetLines) window.amsSetLines(); };   // the levels are also lines on the chart
const px = v => (+v).toLocaleString('bg-BG', { maximumFractionDigits: v < 10 ? 5 : v < 1000 ? 2 : 1 }), cur = () => (window.ams && window.ams.sym) || 'BTCUSDT', symOf = a => a.s || 'BTCUSDT', usd = v => v >= 1e6 ? (v / 1e6).toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' млн $' : Math.round(v / 1e3) + ' хил $';
const price = () => { const m = window.ams && +window.ams.mark; return m > 0 ? m : null; };
const box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box);
let ac = null;
const SOUNDS = { beep: [[880, 0, 0.5]], bell: [[1318, 0, 1.3], [1976, 0, 0.9], [2637, 0, 0.5]], double: [[988, 0, 0.16], [988, 0.22, 0.16]], low: [[330, 0, 0.7], [440, 0.12, 0.6]], rise: [[523, 0, 0.14], [659, 0.14, 0.14], [784, 0.28, 0.3]] };   // [frequency, start, length]
const beep = kind => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const v = Math.max(0.02, Math.min(1, +A.vol || 0.6)) * 0.4;
    for (const [f, at, len] of SOUNDS[kind || A.snd] || SOUNDS.beep) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.05); } } catch (e) {} };
function fire(title, body, cls, quiet) {   // quiet = a short confirmation: no sound, no browser notification
  const t = document.createElement('div'); t.className = 'toast ' + (cls || ''); t.innerHTML = '<b></b><span></span><button type="button" aria-label="Затвори">✕</button>'; t.querySelector('b').textContent = title; t.querySelector('span').textContent = body;
  t.querySelector('button').addEventListener('click', () => t.remove()); box.appendChild(t); setTimeout(() => t.remove(), quiet ? 4500 : 60e3); while (box.children.length > 5) box.firstChild.remove();
  if (quiet) return; if (A.sound) beep(); try { if (window.Notification && Notification.permission === 'granted') new Notification(title, { body, tag: title + body }); } catch (e) {}
}
// price levels: each fires once, when the price reaches it from the side it was on when it was added
let seeded = 0;
setInterval(() => { if (!A.price.length) return; const c = cur(), lastOf = a => symOf(a) === c ? price() : (window.ams && window.ams.last ? window.ams.last(symOf(a)) : null);   // an alert on another contract reads its price from the stream of all contracts
  if (A.price.some(a => symOf(a) !== c) && Date.now() - seeded > 60e3 && window.ams && window.ams.seedTickers) { seeded = Date.now(); window.ams.seedTickers().catch(() => {}); }
  const hit = A.price.filter(a => { const p = lastOf(a); return p > 0 && (a.dir === 'up' ? p >= a.p : p <= a.p); }); if (!hit.length) return;
  A.price = A.price.filter(a => !hit.includes(a)); save(); for (const a of hit) fire(symOf(a) + '.P стигна ' + px(a.p), 'сега е ' + px(lastOf(a) || a.p) + (a.dir === 'up' ? ' · мина нагоре' : ' · мина надолу'), a.dir === 'up' ? 'L' : 'S'); render(); }, 2000);
addEventListener('ams-whale', e => { const x = e.detail; if (A.whale && x && x.u >= A.whale) fire((x.side === 'buy' ? 'Кит купува ' : 'Кит продава ') + usd(x.u), x.q.toLocaleString('bg-BG', { maximumFractionDigits: 1 }) + ' BTC на ' + px(x.p), x.side === 'buy' ? 'L' : 'S'); });
{ const st = $('state'); let last = null; if (st) new MutationObserver(() => { const v = st.textContent.trim(); if (!v || /Зареждане|Loading/.test(v)) return; if (last != null && v !== last && A.bot) fire('Ботът: ' + v, 'преди беше: ' + last); last = v; }).observe(st, { childList: true, characterData: true, subtree: true }); }
function render() {
  const p = price(), perm = !window.Notification ? 'none' : Notification.permission, ap = $('alprice');
  if (ap) ap.innerHTML = A.price.length ? A.price.slice().sort((a, b) => symOf(a).localeCompare(symOf(b)) || b.p - a.p).map(a => `<div class="alr"><b>${px(a.p)}</b><span>${symOf(a)}.P · ${a.dir === 'up' ? 'когато се качи дотам' : 'когато падне дотам'}${p && symOf(a) === cur() ? ' · на ' + Math.abs((a.p / p - 1) * 100).toFixed(1).replace('.', window.amsDec || ',') + '% от цената' : ''}</span><button type="button" data-del="${a.id}" aria-label="Махни">✕</button></div>`).join('') : '<p class="alnone">Няма зададени аларми. Най-лесно се слагат от плюса в края на кръстчето на графиката или с десен клик.</p>';
  const al = $('alinl'); if (al) al.textContent = window.ams && window.ams.symName ? window.ams.symName(cur()) : cur() + '.P';
  if (!$('alwhale')) return;
  $('alwhale').value = String(A.whale); $('albot').checked = !!A.bot; $('alsound').checked = !!A.sound; $('alsnd').value = A.snd; $('alvol').value = String(A.vol);
  $('alperm').innerHTML = perm === 'granted' ? '<span class="ok">Известията от браузъра са разрешени.</span>' : perm === 'denied' ? '<span>Известията от браузъра са забранени за този сайт. Разрешават се от катинарчето до адреса.</span>' : perm === 'none' ? '<span>Този браузър няма известия. Остават звукът и съобщението в страницата.</span>' : '<button type="button" id="alask">Разреши известия от браузъра</button>';
}
const onClick = e => { const del = e.target.closest('[data-del]'); if (del) { A.price = A.price.filter(a => String(a.id) !== del.dataset.del); save(); render(); }
  if (e.target.closest('#alask')) Notification.requestPermission().then(render); if (e.target.closest('#altest')) beep(); };
function mount(el) {   // Settings → Известия: what rings and how
  el.classList.add('aldlg');
  el.innerHTML = `<h4>Звук</h4><label class="alrow sw2"><input type="checkbox" id="alsound"> Пускай звук при аларма</label>
    <label class="alrow">Какъв звук<span class="alsndrow"><select id="alsnd"><option value="beep">Сигнал</option><option value="bell">Камбанка</option><option value="double">Двоен сигнал</option><option value="rise">Възходящ</option><option value="low">Нисък тон</option></select><button type="button" id="altest">Пробвай</button></span></label>
    <label class="alrow">Сила<input type="range" id="alvol" min="0.1" max="1" step="0.1"></label>
    <h4>Известия от браузъра</h4><div class="alperm" id="alperm"></div>
    <h4>Големи поръчки</h4><label class="alrow">Извести ме при пазарна поръчка на BTCUSDT.P<select id="alwhale"><option value="0">изключено</option><option value="1000000">над 1 млн $</option><option value="2000000">над 2 млн $</option><option value="5000000">над 5 млн $</option></select></label>
    <h4>Бот</h4><label class="alrow sw2"><input type="checkbox" id="albot"> Когато присъдата на бота се смени</label>
    <h4>Ценови аларми</h4><p class="alnone">Слагат се от плюса в края на кръстчето на графиката или с десен клик върху нея. <button type="button" class="lnk" id="allist">Виж всички (${A.price.length})</button></p>`;
  render();
  el.addEventListener('click', e => { onClick(e); if (e.target.closest('#allist')) { const d = el.closest('dialog'); if (d) d.close(); openList(); } });
  el.addEventListener('change', e => { const t = e.target; if (t.id === 'alwhale') A.whale = +t.value; else if (t.id === 'albot') A.bot = t.checked; else if (t.id === 'alsound') A.sound = t.checked; else if (t.id === 'alsnd') { A.snd = t.value; beep(); } else if (t.id === 'alvol') { A.vol = +t.value; beep(); } else return; save(); });
}
let ld = null;
function openList() {   // the price levels of every contract, with a field to add one for the contract on the chart
  if (ld) return; ld = document.createElement('dialog'); ld.className = 'ndlg allst';
  ld.innerHTML = `<div class="stghead"><b>Ценови аларми</b><button type="button" class="nd-x" aria-label="Затвори">✕</button></div><div class="aldlg allbody"><form class="aladd" id="aladd"><input id="alin" type="text" inputmode="decimal" placeholder="цена" autocomplete="off" aria-label="Цена за аларма"><button type="submit">Добави за <span id="alinl"></span></button></form><div id="alprice"></div><p class="nd-note">Всяка аларма звънва веднъж и се маха. Работят, докато терминалът е отворен в браузъра, може и в заден таб. <button type="button" class="lnk" id="alset">Звук и известия</button></p></div>`;
  document.body.appendChild(ld); render();
  ld.addEventListener('click', e => { if (e.target === ld || e.target.closest('.nd-x')) return ld.close(); onClick(e); if (e.target.closest('#alset')) { ld.close(); if (window.amsSettings) window.amsSettings.open('alerts'); } });
  ld.querySelector('#aladd').addEventListener('submit', e => { e.preventDefault(); const inp = $('alin'), v = +inp.value.replace(/\s/g, '').replace(',', '.'), p = price(); if (!(v > 0) || !p) { inp.focus(); return; }
    A.price.push({ id: Date.now(), p: v, dir: v >= p ? 'up' : 'down', s: cur() }); save(); inp.value = ''; render(); });
  ld.addEventListener('close', () => { ld.remove(); ld = null; }); ld.showModal();
}
const open = openList;
// from the plus on the chart: a level at this price; it rings once, when the price gets there
const add = v => { const p = price(), d = window.ams && window.ams.sdec ? window.ams.sdec() : 1; v = +(+v).toFixed(d); if (!(v > 0) || !p) return false; A.price.push({ id: Date.now(), p: v, dir: v >= p ? 'up' : 'down', s: cur() }); save(); render();
  fire('Аларма на ' + px(v) + ' · ' + (window.ams && window.ams.symName ? window.ams.symName(cur()) : cur() + '.P'), v >= p ? 'ще звънне, когато цената се качи дотам' : 'ще звънне, когато цената падне дотам', '', true); return true; };
window.amsAlerts = { open, fire, mount, add, list: s => s ? A.price.filter(a => symOf(a) === s) : A.price };
addEventListener('ams-sym', () => { render(); });
}
