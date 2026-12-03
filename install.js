// AMS терминал - бутонът „Приложение“ в края на табовете: как се инсталира сайтът като приложение на компютър и на телефон.
// Където браузърът позволява (Chrome, Edge, Android), има директен бутон „Инсталирай“; другаде показва стъпките.
(function () {
  'use strict';
  const nav = document.getElementById('wtabs'); if (!nav) return;
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;   // вече сме в приложението
  if (app || location.protocol !== 'https:') return;   // на компютъра у дома (localhost) няма какво да се инсталира
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    android = /Android/.test(ua), phone = ios || android || matchMedia('(pointer:coarse) and (max-width:900px)').matches,
    mac = /Macintosh/.test(ua) && !ios, safari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|CriOS|FxiOS/.test(ua), firefox = /Firefox|FxiOS/.test(ua);

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'wt wapp'; btn.title = (window.T || String)('Изтегли AMS като приложение за компютър или телефон');
  btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.5M4.8 6.8 8 10l3.2-3.2M3 13.5h10"/></svg><span>Приложение</span>';
  nav.appendChild(btn);

  const step = (n, h) => `<li><i>${n}</i><span>${h}</span></li>`;
  const ICON = { share: '<svg class="ki" viewBox="0 0 16 16"><path d="M8 10V2.5M5.2 5.2 8 2.5l2.8 2.7M4 7.5H3v6.5h10V7.5h-1"/></svg>',
    dots: '<svg class="ki" viewBox="0 0 16 16"><circle cx="8" cy="3.5" r="1.1"/><circle cx="8" cy="8" r="1.1"/><circle cx="8" cy="12.5" r="1.1"/></svg>',
    inst: '<svg class="ki" viewBox="0 0 16 16"><path d="M2.5 3.5h11v7h-11zM6 13.5h4M8 5v3.6M6.5 7.2 8 8.7l1.5-1.5"/></svg>' };
  const PC = () => `
    <h4>Chrome или Edge</h4><ol class="ap-st">${step(1, 'Натисни иконката „Инсталирай“ ' + ICON.inst + ' вдясно в адресната лента. Ако я няма: менюто ⋮ → „Инсталиране на AMS“.')}${step(2, 'Потвърди с „Инсталирай“.')}${step(3, 'AMS се отваря в собствен прозорец. Иконата е в лентата долу и в менюто „Старт“.')}</ol>
    <h4>Safari на Mac</h4><ol class="ap-st">${step(1, 'Менюто „Файл“ → „Добави към Dock“.')}</ol>
    ${firefox && !phone ? '<p class="nd-note">Firefox не инсталира сайтове като приложения. Отвори сайта в Chrome или Edge.</p>' : ''}`;
  const PH = () => `
    <h4>iPhone${ios ? ' <em>твоят</em>' : ''}</h4><ol class="ap-st">${step(1, 'Отвори сайта в Safari и натисни „Сподели“ ' + ICON.share + ' долу.')}${step(2, 'Избери „Добави към началния екран“.')}${step(3, 'Натисни „Добави“. Иконата AMS се появява до другите приложения.')}</ol>
    <h4>Android${android ? ' <em>твоят</em>' : ''}</h4><ol class="ap-st">${step(1, 'В Chrome натисни менюто ' + ICON.dots + ' горе вдясно.')}${step(2, 'Избери „Инсталиране на приложението“ или „Добавяне към началния екран“.')}${step(3, 'Потвърди. Иконата AMS се появява до другите приложения.')}</ol>
    ${phone ? '' : `<p class="nd-note">Отвори на телефона <b>${location.host}</b> и следвай стъпките.</p>`}
    <p class="nd-note">В приложението влизаш веднъж с акаунта си. После те помни 30 дни.</p>`;

  const open = () => {
    const d = document.createElement('dialog'); d.className = 'ndlg appdlg';
    d.innerHTML = `<div class="nd-h"><img src="/icon-192.png" alt="" width="36" height="36"><div><b>AMS като приложение</b><small>безплатно · без магазини · обновява се само</small></div><button type="button" class="nd-x" aria-label="Затвори">✕</button></div>
      <div class="ap-seg" role="tablist"><button type="button" role="tab" data-k="pc">Компютър</button><button type="button" role="tab" data-k="ph">Телефон</button></div>
      <div class="ap-go"></div><div class="ap-body"></div>`;
    document.body.appendChild(d);
    const go = d.querySelector('.ap-go'), body = d.querySelector('.ap-body');
    const show = k => { for (const b of d.querySelectorAll('.ap-seg button')) { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
      const here = (k === 'ph') === phone, P = window.amsBIP;   // директният бутон е само за устройството, от което гледаш
      go.innerHTML = here && P ? `<button type="button" class="ap-inst">${phone ? 'Инсталирай на този телефон' : 'Инсталирай на този компютър'}</button>` : (here && ios && !safari ? `<p class="nd-note">На iPhone приложението се добавя от Safari.</p>` : '');
      body.innerHTML = k === 'pc' ? PC() : PH(); };
    d.querySelector('.ap-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.k); });
    go.addEventListener('click', async e => { if (!e.target.closest('.ap-inst') || !window.amsBIP) return; const P = window.amsBIP; window.amsBIP = null;
      P.prompt(); const r = await P.userChoice.catch(() => ({})); go.innerHTML = r.outcome === 'accepted' ? `<p class="ap-ok">Инсталирано. Отвори AMS от иконата.</p>` : ''; });
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.nd-x')) d.close(); }); d.addEventListener('close', () => d.remove());
    show(phone ? 'ph' : 'pc'); d.showModal();
  };
  btn.addEventListener('click', open);
  addEventListener('appinstalled', () => { btn.remove(); window.amsBIP = null; });
})();
