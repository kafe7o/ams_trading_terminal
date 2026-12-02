// AMS терминал - прозорецът „Настройки“: Общи (тема), Бот, Аларми, Акаунт. Темата и името се пазят в ams_ui.
{
const KEY = 'ams_ui', $ = id => document.getElementById(id), ME = window.AMS_ME || null;
let U = { tone: 'black', acc: 'orange', name: '' }; try { U = Object.assign(U, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(U)); } catch (e) {} };
const apply = () => { const h = document.documentElement; h.dataset.tone = U.tone; h.dataset.acc = U.acc; const n = $('bname'); if (n && ME) n.textContent = U.name || ME.name || ME.user; else if (n && U.name) n.textContent = U.name; };
apply();
const TONES = [['black', 'Черна', '#0a0a0a'], ['graphite', 'Графит', '#15161a'], ['navy', 'Тъмносиня', '#0a0f1a']], ACCS = [['orange', 'Оранжев', '#ff7a17'], ['blue', 'Син', '#4c8dff'], ['teal', 'Тюркоаз', '#22c1c3'], ['violet', 'Лилав', '#b388ff'], ['gold', 'Златен', '#ffd23f']];
const TABS = [['gen', 'Общи'], ['bot', 'Бот'], ['alerts', 'Аларми'], ['acct', 'Акаунт']];
let dlg = null, cur = 'gen', botMark = null;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function leaveBot() { const sec = $('sec-set'); if (botMark && sec) { botMark.replaceWith(sec); botMark = null; } }
function show(tab) {
  if (!dlg) return; leaveBot(); cur = tab; const pane = dlg.querySelector('.stgpane'); dlg.querySelectorAll('.stgnav button').forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  if (tab === 'gen') pane.innerHTML = `<h3>Тема</h3><p class="stgsub">Основният тон на терминала.</p><div class="sw" data-k="tone">${TONES.map(([k, n, c]) => `<button type="button" data-v="${k}" class="${U.tone === k ? 'on' : ''}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>
      <h3>Акцент</h3><p class="stgsub">Цветът на бутоните, избраните табове и подчертаванията.</p><div class="sw" data-k="acc">${ACCS.map(([k, n, c]) => `<button type="button" data-v="${k}" class="${U.acc === k ? 'on' : ''}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>
      <p class="stgnote">Темата важи за целия терминал и се пази${ME && ME.persist ? ' към акаунта' : ' в този браузър'}. Графиките запазват своите цветове: зелено за ръст, червено за спад.</p>`;
  else if (tab === 'bot') { pane.innerHTML = '<h3>Бот</h3><p class="stgsub">Как ботът смята сигналите и риска. Промените важат веднага.</p><div class="stgbot"></div>'; const sec = $('sec-set'); if (sec) { botMark = document.createComment('sec-set'); sec.before(botMark); pane.querySelector('.stgbot').appendChild(sec); } }
  else if (tab === 'alerts') { pane.innerHTML = '<h3>Аларми</h3><p class="stgsub">Кога да те извести терминалът и с какъв звук. Работят, докато терминалът е отворен в браузъра, може и в заден таб.</p><div class="stgal"></div>'; if (window.amsAlerts) window.amsAlerts.mount(pane.querySelector('.stgal')); }
  else { const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    pane.innerHTML = `<h3>Акаунт</h3>` + (ME ? `<div class="stgrow"><span>Влязъл си като</span><b>${esc(ME.name || ME.user)}</b></div>
      <label class="stgf">Име, което се показва горе вляво<input id="stgname" type="text" maxlength="40" value="${esc(U.name || '')}" placeholder="${esc(ME.name || ME.user)}" autocomplete="off"></label>
      <div class="stgrow"><span>Данните ти</span><b>${ME.persist ? 'пазят се към акаунта, еднакви на всяко устройство' : 'пазят се в този браузър'}</b></div>
      <h3>Имейл, потребителско име и парола</h3><p class="stgsub">Сменят се от настройките на сървъра: Render → ams-terminal → Environment, полетата AMS_USER1 и AMS_USER2 във вида <code>име_или_имейл:парола</code>, после Save, rebuild, and deploy. Оттук още не става, защото на сървъра няма постоянно място, където новата парола да оцелее при рестарт.</p>
      <div class="stgbtns"><a class="go" href="/logout" id="stgout">Изход от акаунта</a></div>` : `<p class="stgsub">${local ? 'Това е терминалът на твоя компютър. Той работи без вход, акаунтите са само на сайта.' : 'Не си влязъл в акаунт.'}</p><label class="stgf">Име, което се показва горе вляво<input id="stgname" type="text" maxlength="40" value="${esc(U.name || '')}" placeholder="Без вход" autocomplete="off"></label>`) + (window.AMS_VER ? `<p class="stgnote">Версия на терминала: ${esc(window.AMS_VER)}</p>` : ''); }
}
function open(tab) {
  if (dlg) return show(tab || cur);
  dlg = document.createElement('dialog'); dlg.className = 'ndlg stg';
  dlg.innerHTML = `<div class="stghead"><b>Настройки</b><button type="button" class="nd-x" aria-label="Затвори">✕</button></div><div class="stgbody"><nav class="stgnav" role="tablist" aria-label="Раздели">${TABS.map(([k, n]) => `<button type="button" role="tab" data-t="${k}">${n}</button>`).join('')}</nav><div class="stgpane"></div></div>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.stghead .nd-x')) return dlg.close(); const t = e.target.closest('.stgnav button'); if (t) return show(t.dataset.t);
    const sw = e.target.closest('.sw button'); if (sw) { U[sw.parentNode.dataset.k] = sw.dataset.v; save(); apply(); sw.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sw)); }
    if (e.target.closest('#stgout') && window.amsFlush) window.amsFlush(); });
  dlg.addEventListener('input', e => { if (e.target.id === 'stgname') { U.name = e.target.value.trim(); save(); apply(); } });
  dlg.addEventListener('close', () => { leaveBot(); dlg.remove(); dlg = null; });
  dlg.showModal(); show(tab || 'gen');
}
window.amsSettings = { open };
}
