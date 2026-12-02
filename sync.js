// AMS терминал - данните на акаунта (само на сайта с логин). Позициите, рисунките, настройките и дневникът се пазят
// към акаунта и са едни и същи на всяко устройство. Зарежда се преди останалите скриптове.
{
const ME = window.AMS_ME || (() => { try { return window.parent !== window ? window.parent.AMS_ME : null; } catch (e) { return null; } })();
if (ME) {
  const top = !!window.AMS_ME, LS = localStorage, rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;
  const KEYS = ['ams_pos', 'ams_draw', 'ams_draw_opts', 'ams_set', 'ams_ov', 'ams_journal', 'ams_ivref', 'ams-vela'];
  const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let rev = (ME.state && ME.state.rev) || 0, dirty = false, timer = null;
  const apply = k => { for (const key of KEYS) { if (key in k) rawSet.call(LS, key, k[key]); else rawDel.call(LS, key); } };
  if (top) {
    try {
      const other = LS.getItem('ams_user') !== ME.user, k = (ME.state && ME.state.k) || {}, has = rev > 0;
      if (other) for (const key of KEYS) rawDel.call(LS, key);   // another account used this browser before
      if (has) apply(k); else if (!other && KEYS.some(key => LS.getItem(key) != null)) dirty = true;   // first time: what this browser has goes to the account
      rawSet.call(LS, 'ams_user', ME.user);
    } catch (e) { /* storage blocked: the page still works, nothing is synced */ }
  }
  const snap = () => { const k = {}; for (const key of KEYS) { const v = LS.getItem(key); if (v != null) k[key] = v; } return JSON.stringify({ by: id, k }); };
  const push = beacon => {
    clearTimeout(timer); if (!dirty) return; dirty = false; const body = snap();
    if (beacon && navigator.sendBeacon) { if (!navigator.sendBeacon('/me/state', new Blob([body], { type: 'application/json' }))) dirty = true; return; }
    fetch('/me/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60e3 })
      .then(r => { if (r.status === 401) { location.href = '/login'; return; } if (!r.ok) throw 0; return r.json(); }).then(j => { if (j && j.rev) rev = j.rev; }).catch(() => { dirty = true; timer = setTimeout(push, 15e3); });
  };
  const mark = key => { if (!KEYS.includes(key)) return; dirty = true; clearTimeout(timer); timer = setTimeout(push, 1500); };
  Storage.prototype.setItem = function (k, v) { rawSet.call(this, k, v); if (this === LS) mark(k); };
  Storage.prototype.removeItem = function (k) { rawDel.call(this, k); if (this === LS) mark(k); };
  addEventListener('pagehide', () => push(true));
  if (dirty) timer = setTimeout(push, 3000);
  if (top) {
    // back on this tab: if another device changed the account meanwhile, take its version
    const check = async () => {
      try {
        const r = await fetch('/me/state', { cache: 'no-store' }); if (r.status === 401) { location.href = '/login'; return; } if (!r.ok) return;
        const s = await r.json(); if (s.rev <= rev) return; if (s.by === id) { rev = s.rev; return; }
        if (dirty) return;   // this device has newer unsaved changes: they win
        apply(s.k || {}); location.reload();
      } catch (e) { /* offline */ }
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) push(true); else check(); });
    setInterval(() => { if (!document.hidden) check(); }, 5 * 60e3);
    // who is signed in + sign out, at the right end of the header
    addEventListener('DOMContentLoaded', () => {
      const hd = document.querySelector('header'); if (!hd) return;
      const el = document.createElement('div'); el.className = 'me';
      el.innerHTML = `<span title="${ME.persist ? 'Данните се пазят към акаунта' : 'Данните се пазят само в този браузър (хранилището не е настроено)'}"><i></i></span><a href="/logout" title="Изход от акаунта">Изход</a>`;
      el.querySelector('span').appendChild(document.createTextNode(ME.name || ME.user)); el.querySelector('i').className = ME.persist ? 'ok' : '';
      el.querySelector('a').addEventListener('click', () => { push(true); });
      hd.appendChild(el);
    });
  }
}
}
