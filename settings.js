// AMS терминал - прозорецът „Настройки“: Общи (тема), Бот, Аларми, Акаунт. Темата и името се пазят в ams_ui.
{
const KEY = 'ams_ui', $ = id => document.getElementById(id), ME = window.AMS_ME || null;
let U = { tone: 'black', acc: 'orange', name: '' }; try { U = Object.assign(U, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(U)); } catch (e) {} };
const apply = () => { const h = document.documentElement, was = h.dataset.tone + h.dataset.acc; h.dataset.tone = U.tone; h.dataset.acc = U.acc; if (was !== U.tone + U.acc) { if (window.amsC) window.amsC.c = null; window.dispatchEvent(new Event('ams-theme')); } const n = $('bname'); if (n && ME) n.textContent = U.name || ME.name || ME.user; else if (n && U.name) n.textContent = U.name; };
apply();
const TONES = [["black", "Черна", "#0a0a0a", "#111214", 0], ["graphite", "Графит", "#121316", "#191a1e", 0], ["navy", "Тъмносиня", "#080c14", "#0e1420", 0], ["ink", "Среднощ", "#0b0914", "#12101f", 0], ["forest", "Гора", "#07100c", "#0c1712", 0], ["coffee", "Кафе", "#110d0a", "#18130f", 0], ["wine", "Вино", "#120a0d", "#1a0f13", 0], ["light", "Светла", "#f1f3f6", "#ffffff", 1], ["paper", "Хартия", "#f3eee4", "#fcf9f3", 1], ["ice", "Лед", "#e8eef6", "#f8fafd", 1]],
  ACCS = [["orange", "Оранжев", "#ff7a17", "#e2590b"], ["blue", "Син", "#4c8dff", "#2563eb"], ["teal", "Тюркоаз", "#22c1c3", "#0c8f96"], ["violet", "Лилав", "#b388ff", "#7c3aed"], ["gold", "Златен", "#ffd23f", "#b07a12"], ["red", "Червен", "#ff4d5e", "#dc2639"], ["green", "Зелен", "#3ddc84", "#0f9d58"], ["pink", "Розов", "#ff5fa2", "#db2777"], ["silver", "Сребрист", "#d7dbe2", "#3d4654"]],
  SETS = [["AMS", "black", "orange"], ["Кехлибар", "black", "gold"], ["Монохром", "graphite", "silver"], ["Океан", "navy", "teal"], ["Среднощ", "ink", "violet"], ["Неон", "ink", "pink"], ["Матрица", "forest", "green"], ["Рубин", "wine", "red"], ["Еспресо", "coffee", "orange"], ["Ден", "light", "blue"], ["Арктика", "ice", "teal"], ["Пергамент", "paper", "orange"]];   // tone: key, name, background, panel, light?  ·  accent: key, name, on dark, on light  ·  set: name, tone, accent
const TABS = [['gen', 'Изглед'], ['lang', 'Език'], ['chart', 'Графика'], ['alerts', 'Известия'], ['acct', 'Акаунт']];
let dlg = null, cur = 'gen', botMark = null;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function leaveBot() {}
function show(tab) {
  if (!dlg) return; leaveBot(); cur = tab; const pane = dlg.querySelector('.stgpane'); dlg.querySelectorAll('.stgnav button').forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  if (tab === 'gen') { const tone = k => TONES.find(x => x[0] === k) || TONES[0], accOf = (k, lt) => { const a = ACCS.find(x => x[0] === k) || ACCS[0]; return a[lt ? 3 : 2]; };
    const sw = (k, list, col) => `<div class="sw" data-k="${k}">${list.map(x => `<button type="button" data-v="${x[0]}" class="${U[k] === x[0] ? 'on' : ''}" aria-pressed="${U[k] === x[0]}"><i style="background:${col(x)}"></i>${x[1]}</button>`).join('')}</div>`;
    const lt = tone(U.tone)[4];
    pane.innerHTML = `<h3>Готови теми</h3><p class="stgsub">Подбрани комбинации от тон и цвят. Избери една или си сглоби своя отдолу.</p><div class="sets">${SETS.map(([n, tk, ak]) => { const t = tone(tk), a = accOf(ak, t[4]), on = U.tone === tk && U.acc === ak;
        return `<button type="button" data-t="${tk}" data-a="${ak}" class="${on ? 'on' : ''}" aria-pressed="${on}"><div class="pv" style="background:${t[2]}"><i style="background:${t[3]}"><b style="background:${a}"></b><s style="left:6px;height:14px;background:#0ecb81"></s><s style="left:12px;height:22px;background:#0ecb81"></s><s style="left:18px;height:11px;background:#f6465d"></s><s style="left:24px;height:18px;background:#0ecb81"></s></i><i style="background:${t[3]}"><u style="background:${a}"></u></i></div><span>${n}</span></button>`; }).join('')}</div>
      <h3>Тон</h3><p class="stgsub">Фонът на терминала.</p><p class="swg">Тъмни</p>${sw('tone', TONES.filter(x => !x[4]), x => x[2])}<p class="swg">Светли</p>${sw('tone', TONES.filter(x => x[4]), x => x[2])}
      <h3>Цвят</h3><p class="stgsub">Бутоните, избраните табове, подчертаванията и акцентните линии в графиките.</p>${sw('acc', ACCS, x => x[lt ? 3 : 2])}
      <p class="stgnote">Темата важи за целия терминал и се пази${ME && ME.persist ? ' към акаунта' : ' в този браузър'}. Зеленото за ръст, червеното за спад и цветовете на твоите индикатори не се променят.</p>`; }
  else if (tab === 'lang') pane.innerHTML = `<h3>Език</h3><p class="stgsub">Езикът на терминала.</p><div class="sw" data-k="lang"><button type="button" data-v="bg" class="${U.lang !== 'en' ? 'on' : ''}">Български</button><button type="button" data-v="en" class="${U.lang === 'en' ? 'on' : ''}">English</button></div>
      <p class="stgnote">Преводът е на всичко, което се вижда при нормална работа. Рядко съобщение може да остане на български.</p>`;
  else if (tab === 'chart') { const on = (k, d) => U[k] == null ? d : U[k], row = (k, d, name, note) => `<label class="stgsw"><input type="checkbox" data-pref="${k}" ${on(k, d) ? 'checked' : ''}><span><b>${name}</b><small>${note}</small></span></label>`;
    pane.innerHTML = `<h3>Графика</h3><p class="stgsub">Как се държи графиката. Промените важат веднага.</p>
      <p class="swg">Кръстче</p><div class="sw" data-k="cross"><button type="button" data-v="free" class="${on('cross', 'free') === 'free' ? 'on' : ''}">Свободно, като в TradingView</button><button type="button" data-v="magnet" class="${on('cross', 'free') === 'magnet' ? 'on' : ''}">Залепва за затварянето на свещта</button></div>
      <div class="stgsws">${row('plus', true, 'Плюс в края на кръстчето', 'Бърза аларма или хоризонтална линия на цената под мишката. Десният клик работи и без него.')}
      ${row('grid', true, 'Мрежа зад свещите', 'Тънките хоризонтални и вертикални линии на графиката.')}
      ${row('dec', true, 'Цена на BTC с десетична', '59 001,5 вместо 59 002. Другите инструменти винаги показват всичките си знаци.')}</div>
      <h3>Прозорецът WINDOW</h3><p class="stgsub">Височината му се помни, докъдето го издърпаш.</p><div class="stgbtns"><button type="button" class="go" id="stgwin">Върни височината по подразбиране</button></div>`; }
  else if (tab === 'alerts') { pane.innerHTML = '<h3>Известия</h3><p class="stgsub">Кога да те извести терминалът и с какъв звук. Работят, докато терминалът е отворен в браузъра, може и в заден таб.</p><div class="stgal"></div>'; if (window.amsAlerts) window.amsAlerts.mount(pane.querySelector('.stgal')); }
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
    const st = e.target.closest('.sets button'), sw = e.target.closest('.sw[data-k] button'); if (st || sw) { if (st) { U.tone = st.dataset.t; U.acc = st.dataset.a; } else U[sw.parentNode.dataset.k] = sw.dataset.v; save(); if (sw && sw.parentNode.dataset.k === 'lang') { if (window.amsFlush) window.amsFlush(); return location.reload(); } apply(); dispatchEvent(new Event('ams-prefs')); const y = dlg.querySelector('.stgpane').scrollTop; show(cur); dlg.querySelector('.stgpane').scrollTop = y; }
    if (e.target.closest('#stgwin')) { try { localStorage.removeItem('ams_winh'); } catch (e2) {} dispatchEvent(new Event('ams-prefs')); e.target.closest('#stgwin').textContent = 'Върната е'; }
    if (e.target.closest('#stgout') && window.amsFlush) window.amsFlush(); });
  dlg.addEventListener('input', e => { if (e.target.id === 'stgname') { U.name = e.target.value.trim(); save(); apply(); } });
  dlg.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.pref; if (k) { U[k] = e.target.checked; save(); dispatchEvent(new Event('ams-prefs')); } });
  dlg.addEventListener('close', () => { leaveBot(); dlg.remove(); dlg = null; });
  dlg.showModal(); show(tab || 'gen');
}
window.amsSettings = { open };
}
