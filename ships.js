// AMS терминал - „Кораби на живо“ в таб „Свят“: AIS сигналите на корабите на секундата (Open Waters AIS, без ключ), танкерите отделно.
// Браузърът се свързва сам: всеки посетител има свои лимити (2 връзки, 20 съобщения/с, 100 кв. градуса). Подложката е CARTO (OpenStreetMap).
{
const root = document.querySelector('.layer[data-l="world"]'), box = document.getElementById('shmap');
if (root && box) {
  const $ = id => document.getElementById(id), T = s => window.T ? window.T(s) : s, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const API = 'https://ais.openwaters.io', AREA = 100;   // анонимният лимит: 100 квадратни градуса наведнъж
  const REG = [['Ротердам', 51.95, 3.9, 8], ['Северно море', 59.6, 4.6, 7], ['Балтика', 59.85, 27.6, 8], ['Сингапур', 1.22, 103.85, 9], ['Хюстън', 29.35, -94.6, 8], ['Ормуз', 26.3, 56.4, 7]];
  const tiles = box.querySelector('.shtiles'), cv = box.querySelector('canvas'), tip = box.querySelector('.shtip');
  let view = (() => { try { const v = JSON.parse(localStorage.getItem('ams_ships') || 'null'); if (v && isFinite(v.lat) && isFinite(v.lon) && v.z >= 3 && v.z <= 13) return v; } catch (e) {} return { lat: REG[0][1], lon: REG[0][2], z: REG[0][3], k: 't' }; })();
  // ---------- Web Mercator: градуси ↔ пиксели на света при мащаб z
  const S = z => 256 * Math.pow(2, z), wx = (lon, z) => (lon + 180) / 360 * S(z), wy = (lat, z) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * S(z); };
  const lonOf = (x, z) => x / S(z) * 360 - 180, latOf = (y, z) => { const n = Math.PI - 2 * Math.PI * y / S(z); return 180 / Math.PI * Math.atan(Math.sinh(n)); };
  const size = () => [box.clientWidth, box.clientHeight], center = () => [wx(view.lon, view.z), wy(view.lat, view.z)];
  const toScreen = (lat, lon) => { const [w, h] = size(), [cx, cy] = center(); return [wx(lon, view.z) - cx + w / 2, wy(lat, view.z) - cy + h / 2]; };
  const bounds = () => { const [w, h] = size(), [cx, cy] = center(); return { s: latOf(cy + h / 2, view.z), n: latOf(cy - h / 2, view.z), w: lonOf(cx - w / 2, view.z), e: lonOf(cx + w / 2, view.z) }; };
  const light = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().replace('#', ''); return c.length >= 6 && (parseInt(c.slice(0, 2), 16) + parseInt(c.slice(2, 4), 16) + parseInt(c.slice(4, 6), 16)) / 3 > 140; };
  // ---------- подложката: плочки 256 px, браузърът ги кешира
  const have = new Map(); let style = '';
  function drawTiles() {
    const [w, h] = size(), [cx, cy] = center(), z = view.z, n = Math.pow(2, z), st = light() ? 'light_all' : 'dark_all', r2 = devicePixelRatio > 1 ? '@2x' : '';
    if (st !== style) { style = st; tiles.textContent = ''; have.clear(); }
    const x0 = Math.floor((cx - w / 2) / 256), x1 = Math.floor((cx + w / 2) / 256), y0 = Math.max(0, Math.floor((cy - h / 2) / 256)), y1 = Math.min(n - 1, Math.floor((cy + h / 2) / 256)), keep = new Set();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const tx = ((x % n) + n) % n, key = `${z}/${x}/${y}`; keep.add(key); let im = have.get(key);
      if (!im) { im = new Image(); im.alt = ''; im.draggable = false; im.src = `https://${'abcd'[(tx + y) % 4]}.basemaps.cartocdn.com/${st}/${z}/${tx}/${y}${r2}.png`; tiles.appendChild(im); have.set(key, im); }
      im.style.transform = `translate(${Math.round(x * 256 - cx + w / 2)}px,${Math.round(y * 256 - cy + h / 2)}px)`;
    }
    for (const [k, im] of have) if (!keep.has(k)) { im.remove(); have.delete(k); }
  }
  // ---------- корабите
  const SH = new Map();   // mmsi → { lat, lon, sog, cog, hdg, t, nav, name, type, flag, dest, dr, len }
  const isTanker = s => s.type >= 80 && s.type <= 89, isCargo = s => s.type >= 70 && s.type <= 79, moving = s => s.sog != null && s.sog >= 1;
  const KIND = { 80: 'танкер', 81: 'танкер (опасен товар А)', 82: 'танкер (опасен товар B)', 83: 'танкер (опасен товар C)', 84: 'танкер (опасен товар D)' };
  const kindOf = s => KIND[s.type] || (isTanker(s) ? 'танкер' : isCargo(s) ? 'товарен' : s.type >= 60 && s.type <= 69 ? 'пътнически' : s.type === 30 ? 'риболовен' : s.type === 52 ? 'влекач' : s.type ? 'друг' : 'неизвестен вид');
  const NAV = { 0: 'плава с двигател', 1: 'на котва', 2: 'не се управлява', 3: 'ограничена маневреност', 5: 'вързан на кей', 7: 'лови риба', 8: 'плава с платна' };
  const live = [], lag = [], src = new Set(); let dirty = true;
  function take(d) {
    const m = d.message || {}, id = d.mmsi; if (!id) return; let s = SH.get(id); if (!s) { s = { id }; SH.set(id, s); }
    const t = Date.parse(d.time) || Date.now();
    if (d.lat != null && d.lon != null && Math.abs(d.lat) <= 90 && Math.abs(d.lon) <= 180 && (!s.t || t >= s.t)) { s.lat = d.lat; s.lon = d.lon; s.t = t;
      if (m.Sog != null && m.Sog < 102.2) s.sog = m.Sog; if (m.Cog != null && m.Cog < 360) s.cog = m.Cog; if (m.TrueHeading != null && m.TrueHeading < 511) s.hdg = m.TrueHeading; if (m.NavigationalStatus != null) s.nav = m.NavigationalStatus; }
    if (m.Name) s.name = m.Name.replace(/@+$/, '').trim(); if (m.ReportA && m.ReportA.Name) s.name = s.name || m.ReportA.Name.trim();
    const ty = m.Type != null ? m.Type : m.ReportB && m.ReportB.ShipType; if (ty) s.type = ty;
    if (m.Destination) s.dest = m.Destination.replace(/@+$/, '').trim(); if (m.MaximumStaticDraught) s.dr = m.MaximumStaticDraught; if (m.Dimension && m.Dimension.A) s.len = m.Dimension.A + m.Dimension.B;
    if (!d.synthesized) { const now = Date.now(); live.push(now); lag.push(now - t); if (lag.length > 300) lag.shift(); }
    if (d.source) src.add(String(d.source).startsWith('station') || String(d.source).startsWith('udp') ? 'доброволци' : d.source);
    dirty = true;
  }
  function takeRest(f) {   // GeoJSON от /v1/vessels: тук идват и имената, дестинацията и газенето на танкерите
    const p = f.properties || {}, id = p.mmsi; if (!id || !f.geometry) return; let s = SH.get(id); if (!s) { s = { id }; SH.set(id, s); }
    const t = Date.parse(p.seen) || 0; if (!s.t || t > s.t) { s.lon = f.geometry.coordinates[0]; s.lat = f.geometry.coordinates[1]; s.t = t; if (p.sog != null) s.sog = p.sog; if (p.cog != null) s.cog = p.cog; if (p.heading != null) s.hdg = p.heading; if (p.nav_status != null) s.nav = p.nav_status; }
    for (const [a, b] of [['name', 'name'], ['type', 'type'], ['flag', 'flag'], ['destination', 'dest'], ['draught', 'dr'], ['length', 'len']]) if (p[a] != null && p[a] !== '') s[b] = p[a];
    if (p.source) src.add(String(p.source).startsWith('station') || String(p.source).startsWith('udp') ? 'доброволци' : p.source);
    dirty = true;
  }
  // ---------- рисуване
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function draw() {
    const [w, h] = size(), dpr = devicePixelRatio || 1; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const acc = css('--acc') || '#f7931a', cargo = '#5b9cf6', other = light() ? 'rgba(60,60,70,.55)' : 'rgba(190,195,205,.45)', all = view.k === 'a', r = view.z >= 10 ? 7 : view.z >= 8 ? 5.5 : 4.5, old = Date.now() - 3600e3;
    const list = []; for (const s of SH.values()) { if (s.lat == null || s.t < old) continue; const tk = isTanker(s); if (!all && !tk) continue; list.push([s, tk]); }
    list.sort((a, b) => a[1] - b[1]);   // танкерите отгоре
    for (const [s, tk] of list) { const [x, y] = toScreen(s.lat, s.lon); if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue; s._x = x; s._y = y;
      const c = tk ? acc : isCargo(s) ? cargo : other, rr = tk ? r : r * 0.75; g.fillStyle = c; g.strokeStyle = light() ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.65)'; g.lineWidth = 1;
      const dir = s.hdg != null ? s.hdg : s.cog;
      if (moving(s) && dir != null) { const a = dir * Math.PI / 180; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -rr * 1.6); g.lineTo(rr * 0.9, rr); g.lineTo(-rr * 0.9, rr); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      else { g.beginPath(); g.arc(x, y, rr * 0.72, 0, 7); g.fill(); g.stroke(); }
      if (hov === s) { g.beginPath(); g.arc(x, y, rr * 2.1, 0, 7); g.strokeStyle = css('--ink') || '#fff'; g.lineWidth = 1.5; g.stroke(); } }
    shown = list; stats();
  }
  let shown = [], hov = null, pinned = false;
  function stats() {
    const b = bounds(), inV = s => s.lat >= b.s && s.lat <= b.n && s.lon >= b.w && s.lon <= b.e, tk = shown.filter(([s, t]) => t && inV(s)).map(x => x[0]), mv = tk.filter(moving), st = tk.length - mv.length;
    const sp = mv.length ? mv.reduce((a, s) => a + s.sog, 0) / mv.length : null, anch = tk.filter(s => s.nav === 1).length;
    $('shsum').innerHTML = `<div><span>Танкери в изгледа</span><b>${tk.length}</b></div><div><span>Плават</span><b>${mv.length}</b></div><div><span>Стоят${anch ? ` (на котва ${anch})` : ''}</span><b>${st}</b></div><div><span>Средна скорост на плаващите</span><b>${sp == null ? '–' : sp.toFixed(1).replace('.', ',') + ' възела'}</b></div>`;
  }
  function liveLine() {
    const now = Date.now(); while (live.length && live[0] < now - 10e3) live.shift(); const rate = live.length / 10, l = [...lag].sort((a, b) => a - b), med = l.length ? l[l.length >> 1] / 1000 : null;
    const el = $('shlive'); if (!ws || ws.readyState !== 1) { el.className = 'shlive off'; el.textContent = err || T('свързване…'); return; }
    const ok = med != null && med < 5; el.className = 'shlive ' + (med == null ? 'wait' : ok ? 'on' : 'slow');
    el.textContent = med == null ? T('чакам сигнали…') : `${ok ? 'на живо' : 'със закъснение'} · ${rate.toFixed(1).replace('.', ',')} съобщения/с · закъснение ~${med < 10 ? med.toFixed(1).replace('.', ',') : Math.round(med)} с`;
    $('shsrc').textContent = [...src].slice(0, 6).join(', ');
  }
  // ---------- връзката: абонамент за видимата площ (до 100 кв. градуса), снимка на последното състояние и после на живо
  let ws = null, err = '', retry = 3e3, subKey = '', restAt = 0, restKey = '';
  const area = () => { const b = bounds(); let { s, n, w, e } = b; w = Math.max(-180, w); e = Math.min(180, e); s = Math.max(-85, s); n = Math.min(85, n);
    const a = (n - s) * (e - w); if (a <= AREA) return [[s, w, n, e], false]; const k = Math.sqrt(AREA / a) * 0.98, cl = (s + n) / 2, co = (w + e) / 2, hl = (n - s) * k / 2, ho = (e - w) * k / 2; return [[cl - hl, co - ho, cl + hl, co + ho], true]; };
  const r4 = v => Math.round(v * 1e4) / 1e4;
  function subscribe() {
    const [bb, cut] = area(), key = bb.map(r4).join(','); $('shcut').hidden = !cut;
    if (ws && ws.readyState === 1 && key !== subKey) { subKey = key; ws.send(JSON.stringify({ type: 'subscribe', bbox: [bb.map(r4)], snapshot: true })); }
    if (key !== restKey || Date.now() - restAt > 60e3) { restKey = key; restAt = Date.now(); fetch(`${API}/v1/vessels?bbox=${bb.map(r4).join(',')}&type=80-89&kind=vessel`).then(r => r.ok ? r.json() : null).then(j => { if (j && j.features) { j.features.forEach(takeRest); paint(); } }).catch(() => {}); }
  }
  function open() {
    if (ws) return; err = ''; subKey = ''; ws = new WebSocket(API.replace('https', 'wss') + '/v1/stream');
    ws.onopen = () => { retry = 3e3; subscribe(); liveLine(); };
    ws.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d.type === 'event') take(d); else if (d.type === 'error') { err = T('AIS: ') + (d.error || 'грешка'); liveLine(); } if (dirty) paint(); };
    ws.onclose = () => { ws = null; liveLine(); if (want()) setTimeout(() => { if (want()) open(); }, retry); retry = Math.min(30e3, retry * 2); };
    ws.onerror = () => { err = T('няма връзка с AIS, опитвам пак'); };
  }
  const close = () => { if (ws) { const w = ws; ws = null; w.onclose = null; w.close(); } };
  // ---------- рисуването и движението на картата
  let raf = 0; const paint = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; drawTiles(); draw(); dirty = false; }); };
  let settle = 0; const moved = () => { paint(); clearTimeout(settle); settle = setTimeout(() => { subscribe(); try { localStorage.setItem('ams_ships', JSON.stringify(view)); } catch (e) {} }, 450); hideTip(); };
  const zoomAt = (dz, px, py) => { const nz = Math.max(3, Math.min(13, view.z + dz)); if (nz === view.z) return; const [w, h] = size(), [cx, cy] = center(), lat = latOf(cy + py - h / 2, view.z), lon = lonOf(cx + px - w / 2, view.z);
    view.z = nz; const nx = wx(lon, nz) - (px - w / 2), ny = wy(lat, nz) - (py - h / 2); view.lon = lonOf(nx, nz); view.lat = latOf(ny, nz); regOn(); moved(); };
  box.addEventListener('wheel', e => { e.preventDefault(); const r = box.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  box.addEventListener('dblclick', e => { const r = box.getBoundingClientRect(); zoomAt(1, e.clientX - r.left, e.clientY - r.top); });
  const ptr = new Map(); let pinch = 0, dragged = false;
  box.addEventListener('pointerdown', e => { if (e.target.closest('button,a')) return; box.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); dragged = false; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  box.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); const r = box.getBoundingClientRect();
    if (!p) { if (e.pointerType === 'mouse' && !pinned) near(e.clientX - r.left, e.clientY - r.top); return; }
    if (ptr.size === 2) { ptr.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && Math.abs(Math.log2(d / pinch)) >= 0.6) { zoomAt(d > pinch ? 1 : -1, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!dragged && Math.hypot(dx, dy) < 4) return; dragged = true; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    const [cx, cy] = center(); view.lon = lonOf(cx - dx, view.z); view.lat = Math.max(-80, Math.min(80, latOf(cy - dy, view.z))); regOn(); moved(); box.classList.add('drag'); });
  const up = e => { const r = box.getBoundingClientRect(); if (ptr.has(e.pointerId) && !dragged && ptr.size === 1) { const s = near(e.clientX - r.left, e.clientY - r.top); pinned = !!s; }
    ptr.delete(e.pointerId); if (ptr.size < 2) pinch = 0; box.classList.remove('drag'); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('pointerleave', () => { if (!pinned) hideTip(); });
  // ---------- подсказката за кораб
  const hideTip = () => { tip.hidden = true; if (hov) { hov = null; paint(); } pinned = false; };
  const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? Math.round(s) + ' с' : s < 5400 ? Math.round(s / 60) + ' мин' : Math.round(s / 3600) + ' ч'; };
  function near(x, y) {
    let best = null, bd = 14; for (const [s] of shown) { if (s._x == null) continue; const d = Math.hypot(s._x - x, s._y - y); if (d < bd) { bd = d; best = s; } }
    if (best !== hov) { hov = best; paint(); } if (!best) { tip.hidden = true; return null; }
    const s = best, rows = [[T('вид'), T(kindOf(s))], [T('флаг'), s.flag], [T('скорост'), s.sog != null ? s.sog.toFixed(1).replace('.', ',') + ' ' + T('възела') : null], [T('курс'), s.cog != null ? Math.round(s.cog) + '°' : null],
      [T('статус'), NAV[s.nav] ? T(NAV[s.nav]) : null], [T('накъде'), s.dest], [T('газене'), s.dr ? String(s.dr).replace('.', ',') + ' м' : null], [T('дължина'), s.len ? s.len + ' м' : null], [T('сигнал'), T('преди') + ' ' + ago(s.t)]].filter(r => r[1] != null && r[1] !== '');
    tip.innerHTML = `<b>${esc(s.name || 'MMSI ' + s.id)}</b>` + rows.map(r => `<span>${esc(r[0])}: ${esc(r[1])}</span>`).join('');
    tip.hidden = false; const [w] = size(); tip.style.left = Math.min(w - 230, Math.max(4, x + 14)) + 'px'; tip.style.top = Math.max(4, y - 10) + 'px'; return s;
  }
  // ---------- бутоните: райони и танкери/всички
  $('shreg').innerHTML = REG.map((r, i) => `<button type="button" class="tf" data-sr="${i}">${r[0]}</button>`).join('');
  function regOn() { root.querySelectorAll('[data-sr]').forEach(b => { const r = REG[+b.dataset.sr]; b.classList.toggle('on', Math.abs(r[1] - view.lat) < 0.05 && Math.abs(r[2] - view.lon) < 0.05 && r[3] === view.z); }); root.querySelectorAll('[data-sk]').forEach(b => b.classList.toggle('on', b.dataset.sk === view.k)); }
  root.addEventListener('click', e => { const b = e.target.closest('[data-sr]'), k = e.target.closest('[data-sk]'), z = e.target.closest('[data-sz]');
    if (b) { const r = REG[+b.dataset.sr]; view.lat = r[1]; view.lon = r[2]; view.z = r[3]; regOn(); moved(); }
    if (k) { view.k = k.dataset.sk; regOn(); moved(); }
    if (z) { const [w, h] = size(); zoomAt(+z.dataset.sz, w / 2, h / 2); } });
  // ---------- пуска се само докато табът „Свят“ се вижда (лимитът е 2 връзки на човек)
  const want = () => (window.amsShown ? window.amsShown('world') : root.classList.contains('on')) && !document.hidden;
  const tick = () => { if (want()) { open(); paint(); } else close(); };
  new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); addEventListener('ams-view', tick); document.addEventListener('visibilitychange', tick); addEventListener('ams-theme', paint);
  new ResizeObserver(() => { paint(); }).observe(box);
  setInterval(() => { if (want()) { liveLine(); if (Date.now() - restAt > 60e3) subscribe(); } }, 1000);
  setInterval(() => { const old = Date.now() - 2 * 3600e3; for (const [k, s] of SH) if (!s.t || s.t < old) SH.delete(k); }, 300e3);   // корабите, които не са се обаждали 2 часа, излизат
  regOn(); tick();
}
}
