// AMS терминал - данните на акаунта (само на сайта с логин). Позициите, рисунките, настройките и дневникът се пазят
// към акаунта и са едни и същи на всяко устройство. Зарежда се преди останалите скриптове.
{
const ME = window.AMS_ME || (() => { try { return window.parent !== window ? window.parent.AMS_ME : null; } catch (e) { return null; } })();
if (ME) {
  const top = !!window.AMS_ME, LS = localStorage, rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;
  const KEYS = ['ams_pos', 'ams_draw', 'ams_draw_opts', 'ams_set', 'ams_ov', 'ams_journal', 'ams_ivref', 'ams-vela', 'ams_alerts', 'ams_whale', 'ams_pins', 'ams_ui', 'ams_ind', 'ams_pine', 'ams_indfav', 'ams_tfpins', 'ams_winh', 'ams_sym', 'ams_symfav', 'ams_draw_x', 'ams_pos_x'];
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
  const rawGet = Storage.prototype.getItem;
  Storage.prototype.setItem = function (k, v) { const same = this === LS && rawGet.call(this, k) === String(v); rawSet.call(this, k, v); if (this === LS && !same) mark(k); };   // the same value again is not a change (no reload ping-pong between two devices)
  Storage.prototype.removeItem = function (k) { rawDel.call(this, k); if (this === LS) mark(k); };
  addEventListener('pagehide', () => push(true));
  if (dirty) timer = setTimeout(push, 3000);
  if (top) {
    // back on this tab: if another device changed the account meanwhile, take its version and reload by itself, no note to click.
    // Not in the middle of work: while this device is being used (a click, a key, a scroll in the last minute) the reload waits.
    let lastUse = 0, pending = false; for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { lastUse = Date.now(); }, { passive: true, capture: true });
    const reload = () => { if (dirty) return; let t = 0; try { t = +sessionStorage.getItem('ams_autoreload') || 0; } catch (e) {} if (Date.now() - t < 120e3) return;   // at most once every 2 minutes
      try { sessionStorage.setItem('ams_autoreload', Date.now()); } catch (e) {} location.reload(); };
    const reloadWhenIdle = back => { if (back || Date.now() - lastUse > 60e3) { reload(); return; } if (!pending) { pending = true; const t = setInterval(() => { if (document.hidden || Date.now() - lastUse < 60e3) return; clearInterval(t); pending = false; reload(); }, 5e3); } };
    const check = async back => {
      try {
        const r = await fetch('/me/state', { cache: 'no-store' }); if (r.status === 401) { location.href = '/login'; return; } if (!r.ok) return;
        const s = await r.json(); if (s.rev <= rev) return; if (s.by === id) { rev = s.rev; return; }
        if (dirty) return;   // this device has newer unsaved changes: they win
        apply(s.k || {}); rev = s.rev; reloadWhenIdle(back);
      } catch (e) { /* offline */ }
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) push(true); else check(true); });
    setInterval(() => { if (!document.hidden) check(false); }, 60e3);   // every minute, so the other device's change arrives soon
    window.amsFlush = () => push(true);   // the menu on the logo (index.html) calls this before signing out
  }
}
}
