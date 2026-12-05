// AMS терминал - „Кораби на живо“ в таб „Свят“: AIS сигналите на корабите на секундата (Open Waters AIS, без ключ), танкерите отделно.
// Клик върху кораб отваря профила му като в Bloomberg: данни за кораба, пътуването, трасето за 1/3/7 дни, „Следи“ и „Само този“.
// Браузърът се свързва сам: всеки посетител има свои лимити (2 връзки, 20 съобщения/с, 100 кв. градуса). Подложката е OpenStreetMap, потъмнена с филтър.
{
const root = document.querySelector('.layer[data-l="world"]'), box = document.getElementById('shmap');
if (root && box) {
  const $ = id => document.getElementById(id), T = s => window.T ? window.T(s) : s, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const API = 'https://ais.openwaters.io', AREA = 100;   // анонимният лимит: 100 квадратни градуса наведнъж
  const REG = [['Ротердам', 51.95, 3.9, 8], ['Северно море', 59.6, 4.6, 7], ['Балтика', 59.85, 27.6, 8], ['Сингапур', 1.22, 103.85, 9], ['Хюстън', 29.35, -94.6, 8], ['Ормуз', 26.3, 56.4, 7]];
  const tiles = box.querySelector('.shtiles'), cv = box.querySelector('canvas'), tip = box.querySelector('.shtip'), card = $('shcard');
  let view = (() => { try { const v = JSON.parse(localStorage.getItem('ams_ships') || 'null'); if (v && isFinite(v.lat) && isFinite(v.lon) && v.z >= 3 && v.z <= 13) return v; } catch (e) {} return { lat: REG[0][1], lon: REG[0][2], z: REG[0][3], k: 't' }; })();
  const num = (v, d = 1) => Number(v).toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
  // ---------- Web Mercator: градуси ↔ пиксели на света при мащаб z
  const S = z => 256 * Math.pow(2, z), wx = (lon, z) => (lon + 180) / 360 * S(z), wy = (lat, z) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * S(z); };
  const lonOf = (x, z) => x / S(z) * 360 - 180, latOf = (y, z) => { const n = Math.PI - 2 * Math.PI * y / S(z); return 180 / Math.PI * Math.atan(Math.sinh(n)); };
  const size = () => [box.clientWidth, box.clientHeight], center = () => [wx(view.lon, view.z), wy(view.lat, view.z)];
  const toScreen = (lat, lon) => { const [w, h] = size(), [cx, cy] = center(); return [wx(lon, view.z) - cx + w / 2, wy(lat, view.z) - cy + h / 2]; };
  const bounds = () => { const [w, h] = size(), [cx, cy] = center(); return { s: latOf(cy + h / 2, view.z), n: latOf(cy - h / 2, view.z), w: lonOf(cx - w / 2, view.z), e: lonOf(cx + w / 2, view.z) }; };
  const light = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().replace('#', ''); return c.length >= 6 && (parseInt(c.slice(0, 2), 16) + parseInt(c.slice(2, 4), 16) + parseInt(c.slice(4, 6), 16)) / 3 > 140; };
  const nm = (a, b) => { const R = 3440.065, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r, h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };   // морски мили
  // ---------- подложката: плочки 256 px, браузърът ги кешира
  const have = new Map(); let style = '';
  function drawTiles() {
    const [w, h] = size(), [cx, cy] = center(), z = view.z, n = Math.pow(2, z), st = light() ? 'light' : 'dark';
    if (st !== style) { style = st; tiles.classList.toggle('dark', st === 'dark'); }
    const x0 = Math.floor((cx - w / 2) / 256), x1 = Math.floor((cx + w / 2) / 256), y0 = Math.max(0, Math.floor((cy - h / 2) / 256)), y1 = Math.min(n - 1, Math.floor((cy + h / 2) / 256)), keep = new Set();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const tx = ((x % n) + n) % n, key = `${z}/${x}/${y}`; keep.add(key); let im = have.get(key);
      if (!im) { im = new Image(); im.alt = ''; im.draggable = false; im.src = `https://tile.openstreetmap.org/${z}/${tx}/${y}.png`; tiles.appendChild(im); have.set(key, im); }
      im.style.transform = `translate(${Math.round(x * 256 - cx + w / 2)}px,${Math.round(y * 256 - cy + h / 2)}px)`;
    }
    for (const [k, im] of have) if (!keep.has(k)) { im.remove(); have.delete(k); }
  }
  // ---------- корабите
  const SH = new Map();   // mmsi → { id, lat, lon, sog, cog, hdg, t, nav, name, type, flag, dest, dr, len, src }
  const isTanker = s => s.type >= 80 && s.type <= 89, isCargo = s => s.type >= 70 && s.type <= 79, moving = s => s.sog != null && s.sog >= 1;
  const KIND = { 80: 'танкер', 81: 'танкер (опасен товар А)', 82: 'танкер (опасен товар B)', 83: 'танкер (опасен товар C)', 84: 'танкер (опасен товар D)' };
  const kindOf = s => KIND[s.type] || (isTanker(s) ? 'танкер' : isCargo(s) ? 'товарен' : s.type >= 60 && s.type <= 69 ? 'пътнически' : s.type === 30 ? 'риболовен' : s.type === 52 ? 'влекач' : s.type ? 'друг' : 'неизвестен вид');
  const NAV = { 0: 'плава с двигател', 1: 'на котва', 2: 'не се управлява', 3: 'ограничена маневреност', 5: 'вързан на кей', 7: 'лови риба', 8: 'плава с платна' };
  const live = [], lag = new Map(), src = new Set(); let dirty = true;   // lag: per source, so one that comes in batches (aishub) does not paint the live ones as late
  const srcName = v => String(v).startsWith('station') || String(v).startsWith('udp') ? 'доброволци' : String(v);
  const get = id => { let s = SH.get(id); if (!s) { s = { id }; SH.set(id, s); } return s; };
  function take(d) {
    const m = d.message || {}, id = d.mmsi; if (!id) return; const s = get(id), t = Date.parse(d.time) || Date.now();
    if (d.lat != null && d.lon != null && Math.abs(d.lat) <= 90 && Math.abs(d.lon) <= 180 && (!s.t || t >= s.t)) { s.lat = d.lat; s.lon = d.lon; s.t = t; s.src = d.source;
      if (m.Sog != null && m.Sog < 102.2) s.sog = m.Sog; if (m.Cog != null && m.Cog < 360) s.cog = m.Cog; if (m.TrueHeading != null && m.TrueHeading < 511) s.hdg = m.TrueHeading; if (m.NavigationalStatus != null) s.nav = m.NavigationalStatus;
      if (sel && sel.id === id) onSelMove(s); }
    if (m.Name) s.name = m.Name.replace(/@+$/, '').trim(); if (m.ReportA && m.ReportA.Name) s.name = s.name || m.ReportA.Name.trim();
    const ty = m.Type != null ? m.Type : m.ReportB && m.ReportB.ShipType; if (ty) s.type = ty;
    if (m.Destination) s.dest = m.Destination.replace(/@+$/, '').trim(); if (m.MaximumStaticDraught) s.dr = m.MaximumStaticDraught; if (m.Dimension && m.Dimension.A) s.len = m.Dimension.A + m.Dimension.B;
    // the snapshot sent right after subscribing replays old signals: they move the ships, they are not the delay
    if (!d.synthesized && !(Date.now() - subAt < 5000 && t < subAt)) { const now = Date.now(), g = srcName(d.source || '?'); live.push(now); let a = lag.get(g); if (!a) lag.set(g, a = []); a.push([now, now - t]); if (a.length > 300) a.shift(); }
    if (d.source) src.add(srcName(d.source));
    dirty = true;
  }
  function takeRest(f) {   // GeoJSON от /v1/vessels: тук идват и имената, дестинацията и газенето
    const p = f.properties || {}, id = p.mmsi; if (!id || !f.geometry) return null; const s = get(id);
    const t = Date.parse(p.seen) || 0; if (!s.t || t > s.t) { s.lon = f.geometry.coordinates[0]; s.lat = f.geometry.coordinates[1]; s.t = t; s.src = p.source; if (p.sog != null) s.sog = p.sog; if (p.cog != null) s.cog = p.cog; if (p.heading != null) s.hdg = p.heading; if (p.nav_status != null) s.nav = p.nav_status; }
    for (const [a, b] of [['name', 'name'], ['type', 'type'], ['flag', 'flag'], ['destination', 'dest'], ['draught', 'dr'], ['length', 'len']]) if (p[a] != null && p[a] !== '') s[b] = p[a];
    if (p.source) src.add(srcName(p.source));
    dirty = true; return s;
  }
  // ---------- рисуване
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let shown = [], hov = null, sel = null;   // sel: { id, info, tr: { pts: [[lat, lon, t, sog]], br: Set, last }, span, follow, only }
  function draw() {
    const [w, h] = size(), dpr = devicePixelRatio || 1; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const acc = css('--acc') || '#f7931a', ink = css('--ink') || '#fff', cargo = '#5b9cf6', other = light() ? 'rgba(60,60,70,.55)' : 'rgba(190,195,205,.45)', all = view.k === 'a', r = view.z >= 10 ? 7 : view.z >= 8 ? 5.5 : 4.5, old = Date.now() - 3600e3, gone = Date.now() - 12 * 3600e3;   // over an hour without a signal: still shown where it was last heard, faded and hollow; over 12 hours: hidden
    // трасето на избрания кораб: по-старото е по-бледо, там където няма сигнал линията прекъсва
    if (sel && sel.tr && sel.tr.pts.length) { const P = sel.tr.pts.map(p => toScreen(p[0], p[1])), n = P.length; g.lineWidth = 2; g.lineCap = 'round'; g.strokeStyle = acc;
      for (let i = 1; i < n; i++) { if (sel.tr.br.has(i)) continue; g.globalAlpha = 0.25 + 0.7 * i / n; g.beginPath(); g.moveTo(P[i - 1][0], P[i - 1][1]); g.lineTo(P[i][0], P[i][1]); g.stroke(); }
      const s = SH.get(sel.id); if (s && s.lat != null && s.t > sel.tr.last) { const q = toScreen(s.lat, s.lon); g.globalAlpha = 0.95; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(P[n - 1][0], P[n - 1][1]); g.lineTo(q[0], q[1]); g.stroke(); g.setLineDash([]); }
      g.globalAlpha = 1; g.fillStyle = acc; const st = Math.max(1, Math.round(n / 40)); for (let i = 0; i < n; i += st) { g.beginPath(); g.arc(P[i][0], P[i][1], 1.6, 0, 7); g.fill(); }
      g.beginPath(); g.arc(P[0][0], P[0][1], 3.5, 0, 7); g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke(); }
    const list = []; for (const s of SH.values()) { if (s.lat == null || s.t < gone || (sel && sel.id === s.id)) continue; const tk = isTanker(s); if ((sel && sel.only) || (!all && !tk)) continue; list.push([s, tk]); }
    list.sort((a, b) => a[1] - b[1]);   // танкерите отгоре
    if (sel) { const s = SH.get(sel.id); if (s && s.lat != null) list.push([s, isTanker(s)]); }   // избраният най-отгоре
    for (const [s, tk] of list) { const [x, y] = toScreen(s.lat, s.lon); if (x < -10 || y < -10 || x > w + 10 || y > h + 10) { s._x = null; continue; } s._x = x; s._y = y;
      const me = sel && sel.id === s.id, c = tk ? acc : isCargo(s) ? cargo : other, rr = tk || me ? r : r * 0.75; g.fillStyle = c; g.strokeStyle = light() ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.65)'; g.lineWidth = 1;
      const dir = s.hdg != null ? s.hdg : s.cog;
      if (s.t < old && !me) { g.globalAlpha = 0.5; g.beginPath(); g.arc(x, y, rr * 0.72, 0, 7); g.strokeStyle = c; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1; }   // last position over an hour ago: no direction, no fill
      else if (moving(s) && dir != null) { const a = dir * Math.PI / 180; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -rr * 1.6); g.lineTo(rr * 0.9, rr); g.lineTo(-rr * 0.9, rr); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      else { g.beginPath(); g.arc(x, y, rr * 0.72, 0, 7); g.fill(); g.stroke(); }
      if (hov === s || me) { g.beginPath(); g.arc(x, y, rr * 2.1, 0, 7); g.strokeStyle = ink; g.lineWidth = me ? 2 : 1.5; g.stroke(); } }
    shown = list; stats();
  }
  function stats() {
    const b = bounds(), inV = s => s.lat >= b.s && s.lat <= b.n && s.lon >= b.w && s.lon <= b.e, tk = [], old = Date.now() - 3600e3; for (const s of SH.values()) if (s.lat != null && isTanker(s) && s.t > old && inV(s)) tk.push(s);
    const mv = tk.filter(moving), sp = mv.length ? mv.reduce((a, s) => a + s.sog, 0) / mv.length : null, anch = tk.filter(s => s.nav === 1).length;
    $('shsum').innerHTML = `<div><span>Танкери в изгледа</span><b>${tk.length}</b></div><div><span>Плават</span><b>${mv.length}</b></div><div><span>Стоят${anch ? ` (на котва ${anch})` : ''}</span><b>${tk.length - mv.length}</b></div><div><span>Средна скорост на плаващите</span><b>${sp == null ? '–' : num(sp) + ' възела'}</b></div>`;
  }
  function liveLine() {
    const now = Date.now(); while (live.length && live[0] < now - 10e3) live.shift(); const rate = live.length / 10, sec = v => v < 10 ? num(v) : Math.round(v), per = [];
    for (const [g, a] of lag) { while (a.length && a[0][0] < now - 180e3) a.shift(); if (!a.length) continue; const l = a.map(x => x[1]).sort((x, y) => x - y); per.push([g, l[l.length >> 1] / 1000]); }
    per.sort((a, b) => a[1] - b[1]); const fast = per.filter(x => x[1] < 5), slow = per.filter(x => x[1] >= 5), med = per.length ? per[0][1] : null;   // the freshest source sets the verdict, the late ones are named
    const el = $('shlive'); if (!ws || ws.readyState !== 1) { el.className = 'shlive off'; el.textContent = err || T('свързване…'); return; }
    const ok = fast.length > 0; el.className = 'shlive ' + (med == null ? 'wait' : ok ? 'on' : 'slow');
    const rt = `${num(rate)} ${T('съобщения/с')}`;   // every word through T: the sources and the numbers combine in too many ways for whole sentences in the dictionary
    el.textContent = med == null ? T('чакам сигнали…') : (ok ? `${T('на живо')} · ${rt} · ${fast.map(x => T(x[0])).join(', ')} ~${sec(Math.max(...fast.map(x => x[1])))} ${T('с')}` : `${T('със закъснение')} · ${rt}`)
      + slow.map(([g, v]) => ` · ${T(g)} ~${sec(v)} ${T('с')}${g === 'aishub' ? ' ' + T('(идва на порции)') : ''}`).join('');
    $('shsrc').textContent = [...src].slice(0, 6).map(T).join(', ');
    if (sel) cardNow();
  }
  // ---------- връзката: абонамент за видимата площ с запас (до 100 кв. градуса) плюс избрания кораб; снимка на последното състояние и после на живо
  let ws = null, err = '', retry = 3e3, subB = null, subZ = 0, subSel = null, restAt = 0, restKey = '', subAt = 0;
  const r4 = v => Math.round(v * 1e4) / 1e4, clip = ([s, w, n, e]) => [Math.max(-85, s), Math.max(-180, w), Math.min(85, n), Math.min(180, e)];
  const grow = (bb, k) => { const hl = (bb[2] - bb[0]) * k / 2, ho = (bb[3] - bb[1]) * k / 2, cl = (bb[0] + bb[2]) / 2, co = (bb[1] + bb[3]) / 2; return clip([cl - hl, co - ho, cl + hl, co + ho]); };
  const areaOf = b => (b[2] - b[0]) * (b[3] - b[1]), inside = (o, i) => !!o && i[0] >= o[0] && i[1] >= o[1] && i[2] <= o[2] && i[3] <= o[3];
  function subscribe(force) {
    const b = bounds(), vis = clip([b.s, b.w, b.n, b.e]), cut = areaOf(vis) > AREA; $('shcut').hidden = !cut;
    let bb = grow(vis, 1.5); if (areaOf(bb) > AREA) bb = grow(bb, Math.sqrt(AREA / areaOf(bb)) * 0.98); bb = bb.map(r4);
    const sid = sel ? sel.id : null, stale = cut ? subZ !== view.z || !inside(vis, subB) && !inside(subB, grow(vis, 0.5)) : !inside(subB, vis);   // при малко местене не сменя абонамента
    if (ws && ws.readyState === 1 && (force || stale || subZ !== view.z || subSel !== sid)) { subB = bb; subZ = view.z; subSel = sid; const msg = { type: 'subscribe', bbox: [bb], snapshot: true }; if (sid) msg.mmsi = [sid]; subAt = Date.now(); ws.send(JSON.stringify(msg)); }
    const key = (subB || bb).join(','); if (key !== restKey || Date.now() - restAt > 60e3) { restKey = key; restAt = Date.now(); fetch(`${API}/v1/vessels?bbox=${key}&type=80-89&kind=vessel`).then(r => r.ok ? r.json() : null).then(j => { if (j && j.features) { j.features.forEach(takeRest); paint(); } }).catch(() => {}); }
  }
  function open() {
    if (ws) return; err = ''; subB = null; ws = new WebSocket(API.replace('https', 'wss') + '/v1/stream');
    ws.onopen = () => { retry = 3e3; subscribe(true); liveLine(); };
    ws.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (d.type === 'event') take(d); else if (d.type === 'error') { err = T('AIS: ') + (d.error || 'грешка'); liveLine(); } if (dirty) paint(); };
    ws.onclose = () => { ws = null; liveLine(); if (want()) setTimeout(() => { if (want()) open(); }, retry); retry = Math.min(30e3, retry * 2); };
    ws.onerror = () => { err = T('няма връзка с AIS, опитвам пак'); };
  }
  const close = () => { if (ws) { const w = ws; ws = null; w.onclose = null; w.close(); } };
  // ---------- рисуването и движението на картата
  let raf = 0; const paint = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; drawTiles(); draw(); dirty = false; }); };
  const save = () => { try { localStorage.setItem('ams_ships', JSON.stringify({ lat: view.lat, lon: view.lon, z: view.z, k: view.k, sel: sel ? sel.id : null })); } catch (e) {} };
  let settle = 0; const moved = () => { paint(); clearTimeout(settle); settle = setTimeout(() => { subscribe(); save(); }, 450); hideTip(); };
  const goTo = (lat, lon, z) => { view.lat = lat; view.lon = lon; if (z) view.z = z; regOn(); moved(); };
  const zoomAt = (dz, px, py) => { const nz = Math.max(3, Math.min(13, view.z + dz)); if (nz === view.z) return; const [w, h] = size(), [cx, cy] = center(), lat = latOf(cy + py - h / 2, view.z), lon = lonOf(cx + px - w / 2, view.z);
    view.z = nz; const nx = wx(lon, nz) - (px - w / 2), ny = wy(lat, nz) - (py - h / 2); view.lon = lonOf(nx, nz); view.lat = latOf(ny, nz); regOn(); moved(); };
  box.addEventListener('wheel', e => { if (e.target.closest('.shcard,.shres')) return; e.preventDefault(); const r = box.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  box.addEventListener('dblclick', e => { if (e.target.closest('.shcard,.shzoom')) return; const r = box.getBoundingClientRect(); zoomAt(1, e.clientX - r.left, e.clientY - r.top); });
  const ptr = new Map(); let pinch = 0, dragged = false;
  box.addEventListener('pointerdown', e => { if (e.target.closest('button,a,input,.shcard')) return; box.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); dragged = false; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  box.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId), r = box.getBoundingClientRect();
    if (!p) { if (e.pointerType === 'mouse') { if (e.target.closest('.shcard,.shzoom')) hideTip(); else near(e.clientX - r.left, e.clientY - r.top); } return; }
    if (ptr.size === 2) { ptr.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && Math.abs(Math.log2(d / pinch)) >= 0.6) { zoomAt(d > pinch ? 1 : -1, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!dragged && Math.hypot(dx, dy) < 4) return; dragged = true; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (sel && sel.follow) { sel.follow = false; cardBtns(); }   // местиш картата сам: спира да следи
    const [cx, cy] = center(); view.lon = lonOf(cx - dx, view.z); view.lat = Math.max(-80, Math.min(80, latOf(cy - dy, view.z))); regOn(); moved(); box.classList.add('drag'); });
  const up = e => { const r = box.getBoundingClientRect(); if (ptr.has(e.pointerId) && !dragged && ptr.size === 1) { const s = near(e.clientX - r.left, e.clientY - r.top); if (s) { tip.hidden = true; select(s.id); } }
    ptr.delete(e.pointerId); if (ptr.size < 2) pinch = 0; box.classList.remove('drag'); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('pointerleave', () => hideTip());
  // ---------- подсказката при посочване
  const hideTip = () => { tip.hidden = true; if (hov) { hov = null; paint(); } };
  const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? Math.round(s) + ' с' : s < 5400 ? Math.round(s / 60) + ' мин' : s < 172800 ? Math.round(s / 3600) + ' ч' : Math.round(s / 86400) + ' дни'; };
  function near(x, y) {
    let best = null, bd = 14; for (const [s] of shown) { if (s._x == null) continue; const d = Math.hypot(s._x - x, s._y - y); if (d < bd) { bd = d; best = s; } }
    if (best !== hov) { hov = best; paint(); } if (!best) { tip.hidden = true; return null; }
    const s = best; tip.innerHTML = `<b>${esc(s.name || 'MMSI ' + s.id)}</b><span>${esc(T(kindOf(s)))}${s.sog != null ? ' · ' + num(s.sog) + ' ' + T('възела') : ''}${s.dest ? ' · → ' + esc(s.dest) : ''}</span>${s.t ? `<span>${T('сигнал преди')} ${ago(s.t)}${s.t < Date.now() - 3600e3 ? ' · ' + T('позицията е стара') : ''}</span>` : ''}<span class="tipk">${T('клик за профила')}</span>`;
    tip.hidden = false; const [w] = size(); tip.style.left = Math.min(w - 230, Math.max(4, x + 14)) + 'px'; tip.style.top = Math.max(4, y - 10) + 'px'; return s;
  }
  // ---------- профилът на кораба (като в Bloomberg): данни, пътуване, трасе, следене
  const etaOf = s => { const m = /^(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(s || ''); if (!m || m[1] === '00' || m[2] === '00') return null; const now = new Date(); let t = Date.UTC(now.getUTCFullYear(), +m[1] - 1, +m[2], +m[3], +m[4]); if (t < Date.now() - 180 * 864e5) t = Date.UTC(now.getUTCFullYear() + 1, +m[1] - 1, +m[2], +m[3], +m[4]); return t; };
  const when = t => { const d = new Date(t); return ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + d.toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' }); };
  const row = (k, v) => v == null || v === '' ? '' : `<div><span>${esc(T(k))}</span><b>${v}</b></div>`;
  async function select(id, fly) {
    if (sel && sel.id === id) { if (card.hidden) { card.hidden = false; cardAll(); } return; }
    const me = sel = { id, span: 1, follow: false, only: false, info: null, tr: null }; save(); card.hidden = false; card.innerHTML = `<p class="shload">${T('Зареждане…')}</p>`; subscribe(true); paint();
    try { const f = await fetch(`${API}/v1/vessels/${id}`).then(r => { if (!r.ok) throw new Error('Open Waters ' + r.status); return r.json(); }); if (sel !== me) return; me.info = f.properties || {}; const s = takeRest(f); if (fly && s && s.lat != null) goTo(s.lat, s.lon, Math.max(view.z, 9)); }
    catch (e) { if (sel === me) me.info = { err: String(e.message || e) }; }
    if (sel === me) { cardAll(); loadTrack(); paint(); lift(); }
  }
  const lift = () => { const s = sel && SH.get(sel.id), [w, h] = size(); if (!s || s.lat == null || w > 700) return; const p = toScreen(s.lat, s.lon); if (p[1] < h * 0.35) return;   // на телефона профилът е отдолу: корабът отива в горната част
    const [cx, cy] = center(); view.lat = latOf(cy + p[1] - h * 0.22, view.z); view.lon = lonOf(cx + p[0] - w / 2, view.z); regOn(); moved(); };
  async function loadTrack() {
    const me = sel; if (!me) return; me.tr = null; cardTrack(T('зареждам трасето…')); paint();
    try { const from = new Date(Date.now() - me.span * 864e5).toISOString(), j = await fetch(`${API}/v1/vessels/${me.id}/track?from=${from}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      if (sel !== me) return; const c = (j.geometry && j.geometry.coordinates) || [], p = j.properties || {}, tm = p.times || [];
      me.tr = { pts: c.map((q, i) => [q[1], q[0], Date.parse(tm[i]) || 0, p.sog ? p.sog[i] : null]), br: new Set(p.breaks || []), last: Date.parse(tm[tm.length - 1]) || 0 };
      cardTrack(); paint(); } catch (e) { if (sel === me) cardTrack(T('няма трасе за този период')); }
  }
  function cardAll() {
    if (!sel) return; const s = SH.get(sel.id) || { id: sel.id }, i = sel.info || {}, P = i.particulars || {}, eta = etaOf(i.eta);
    const flag = i.flag || s.flag, ttl = esc(i.name || s.name || 'MMSI ' + sel.id), len = i.length || s.len, dims = len ? len + (i.beam ? ' × ' + i.beam : '') + ' м' : null;
    card.innerHTML = `<div class="shch"><div><b>${ttl}</b><span>${esc(T(kindOf({ type: i.type || s.type })))}${flag ? ' · ' + esc(flag) : ''}${P.registry ? ' · ' + esc(P.registry) : ''}</span></div><button type="button" class="shx" aria-label="Затвори">×</button></div>
      <div class="shbtns"><button type="button" class="tf" data-sc="follow">Следи</button><button type="button" class="tf" data-sc="only">Само този</button><button type="button" class="tf" data-sc="go">Покажи трасето</button></div>
      <h4>Сега</h4><div class="shkv" id="shnow"></div>
      <h4>Пътуване</h4><div class="shkv">${row('Накъде', i.destination || s.dest ? esc(i.destination || s.dest) : null)}${row('Пристига (ETA)', eta ? when(eta) + ' · ' + (eta > Date.now() ? T('след') + ' ' + ago(2 * Date.now() - eta) : T('минало')) : null)}${row('Газене', i.draught || s.dr ? num(i.draught || s.dr) + ' м' : null)}</div>
      <h4 class="shtrh">Трасе <span class="tfs"><button type="button" class="tf" data-sp="1">24 ч</button><button type="button" class="tf" data-sp="3">3 дни</button><button type="button" class="tf" data-sp="7">7 дни</button></span></h4><div class="shkv" id="shtr"></div>
      <h4>Кораб</h4><div class="shkv">${row('IMO', i.imo ? +i.imo : null)}${row('MMSI', sel.id)}${row('Позивна', i.callsign ? esc(i.callsign) : null)}${row('Размери', dims)}${row('Товароносимост (DWT)', P.deadweight ? (+P.deadweight).toLocaleString('bg-BG') + ' т' : null)}${row('Бруто тонаж', P.gross_tonnage ? (+P.gross_tonnage).toLocaleString('bg-BG') : null)}${row('Построен', P.year_built ? +P.year_built : null)}${row('Първи сигнал', i.first_seen ? new Date(i.first_seen).toLocaleDateString('bg-BG') : null)}</div>
      ${i.err ? `<p class="shload">${T('Подробностите не се заредиха')} (${esc(i.err)}).</p>` : ''}
      ${i.imo ? `<p class="shlinks">${T('Още за кораба')}: <a href="https://www.marinetraffic.com/en/ais/details/ships/imo:${+i.imo}" target="_blank" rel="noopener">MarineTraffic</a> · <a href="https://www.vesselfinder.com/vessels/details/${+i.imo}" target="_blank" rel="noopener">VesselFinder</a></p>` : ''}`;
    cardNow(); cardTrack(); cardBtns();
  }
  function cardNow() {
    const el = $('shnow'); if (!el || !sel) return; const s = SH.get(sel.id) || {}, i = sel.info || {};
    el.innerHTML = row('Скорост', s.sog != null ? num(s.sog) + ' ' + T('възела') : null) + row('Курс', s.cog != null ? Math.round(s.cog) + '°' : null) + row('Статус', NAV[s.nav] ? esc(T(NAV[s.nav])) : null) + row('Близо до', i.near ? esc(i.near) : null) + row('Сигнал', s.t ? T('преди') + ' ' + ago(s.t) + (s.src ? ' · ' + esc(srcName(s.src)) : '') : null);
  }
  function cardTrack(msg) {
    const el = $('shtr'); if (!el || !sel) return; card.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', +b.dataset.sp === sel.span));
    if (msg || !sel.tr) { el.innerHTML = msg ? `<p class="shload">${esc(msg)}</p>` : ''; return; }
    const P = sel.tr.pts; if (P.length < 2) { el.innerHTML = `<p class="shload">${T('няма движение за този период')}</p>`; return; }
    let d = 0; for (let k = 1; k < P.length; k++) if (!sel.tr.br.has(k)) d += nm(P[k - 1], P[k]); const hrs = (P[P.length - 1][2] - P[0][2]) / 3600e3, sg = P.filter(p => p[3] != null), still = sg.length ? sg.filter(p => p[3] < 0.5).length / sg.length : null;
    el.innerHTML = row('Изминал', num(d, 0) + ' ' + T('морски мили')) + row('Средна скорост', hrs > 0.2 ? num(d / hrs) + ' ' + T('възела') : null) + row('Стоял', still == null ? null : Math.round(still * 100) + '% ' + T('от точките')) + row('Начало на трасето', P[0][2] ? when(P[0][2]) : null);
  }
  function cardBtns() { if (!sel) return; card.querySelectorAll('[data-sc]').forEach(b => { const k = b.dataset.sc; if (k !== 'go') { b.classList.toggle('on', !!sel[k]); b.setAttribute('aria-pressed', String(!!sel[k])); } }); }
  function onSelMove(s) { if (sel.follow) { view.lat = s.lat; view.lon = s.lon; moved(); } }
  const unselect = () => { sel = null; card.hidden = true; card.innerHTML = ''; save(); subscribe(true); paint(); };
  const fit = pts => { let s = 90, n = -90, w = 180, e = -180; for (const p of pts) { s = Math.min(s, p[0]); n = Math.max(n, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]); }
    const [W, H] = size(); let z = 13; while (z > 3 && (wx(e, z) - wx(w, z) > W * 0.7 || wy(s, z) - wy(n, z) > H * 0.8)) z--; goTo((s + n) / 2, (w + e) / 2, z); };
  card.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !sel) return;
    if (b.classList.contains('shx')) return unselect();
    if (b.dataset.sp) { sel.span = +b.dataset.sp; loadTrack(); }
    const k = b.dataset.sc, s = SH.get(sel.id);
    if (k === 'follow') { sel.follow = !sel.follow; if (sel.follow && s && s.lat != null) goTo(s.lat, s.lon, Math.max(view.z, 9)); }
    if (k === 'only') { sel.only = !sel.only; paint(); }
    if (k === 'go') { sel.follow = false; if (sel.tr && sel.tr.pts.length > 1) fit(sel.tr.pts.concat(s && s.lat != null ? [[s.lat, s.lon]] : [])); else if (s && s.lat != null) goTo(s.lat, s.lon, Math.max(view.z, 9)); }
    cardBtns(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && sel && want() && document.activeElement !== qi) unselect(); });
  // ---------- търсене на кораб по име или MMSI
  const qi = $('shq'), qr = $('shres'); let qt = 0, qn = 0;
  qi.addEventListener('input', () => { clearTimeout(qt); const v = qi.value.trim(); if (v.length < 2) { qr.hidden = true; return; } qt = setTimeout(() => find(v), 300); });
  qi.addEventListener('keydown', e => { if (e.key === 'Escape') { qr.hidden = true; qi.blur(); } if (e.key === 'Enter') { const a = qr.querySelector('[data-mm]'); if (a) a.click(); } });
  async function find(v) {
    const my = ++qn; qr.hidden = false; qr.innerHTML = `<p>${T('търся…')}</p>`;
    try { let fs; if (/^\d{9}$/.test(v)) { const f = await fetch(`${API}/v1/vessels/${v}`).then(r => r.ok ? r.json() : null); fs = f ? [f] : []; } else fs = (await fetch(`${API}/v1/vessels?q=${encodeURIComponent(v)}`).then(r => r.json())).features || [];
      if (my !== qn) return; fs.sort((a, b) => isTanker(b.properties) - isTanker(a.properties));
      qr.innerHTML = fs.length ? fs.slice(0, 12).map(f => { const p = f.properties; return `<button type="button" data-mm="${+p.mmsi}"><b>${esc(p.name || p.mmsi)}</b><span>${esc(T(kindOf(p)))}${p.flag ? ' · ' + esc(p.flag) : ''}${p.seen ? ' · ' + T('сигнал преди') + ' ' + ago(Date.parse(p.seen)) : ''}</span></button>`; }).join('') : `<p>${T('Няма такъв кораб.')}</p>`;
      qr._f = new Map(fs.map(f => [f.properties.mmsi, f])); } catch (e) { if (my === qn) qr.innerHTML = `<p>${T('Търсенето не стана')} (${esc(e.message || e)}).</p>`; }
  }
  qr.addEventListener('click', e => { const b = e.target.closest('[data-mm]'); if (!b) return; const f = qr._f && qr._f.get(+b.dataset.mm); if (f) takeRest(f); qr.hidden = true; qi.value = ''; select(+b.dataset.mm, true); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.shfind')) qr.hidden = true; });
  // ---------- бутоните: райони и танкери/всички
  $('shreg').innerHTML = REG.map((r, i) => `<button type="button" class="tf" data-sr="${i}">${r[0]}</button>`).join('');
  function regOn() { root.querySelectorAll('[data-sr]').forEach(b => { const r = REG[+b.dataset.sr]; b.classList.toggle('on', Math.abs(r[1] - view.lat) < 0.05 && Math.abs(r[2] - view.lon) < 0.05 && r[3] === view.z); }); root.querySelectorAll('[data-sk]').forEach(b => b.classList.toggle('on', b.dataset.sk === view.k)); }
  root.addEventListener('click', e => { const b = e.target.closest('[data-sr]'), k = e.target.closest('[data-sk]'), z = e.target.closest('[data-sz]');
    if (b) { if (sel) { sel.follow = false; cardBtns(); } const r = REG[+b.dataset.sr]; goTo(r[1], r[2], r[3]); }
    if (k) { view.k = k.dataset.sk; regOn(); moved(); }
    if (z) { const [w, h] = size(); zoomAt(+z.dataset.sz, w / 2, h / 2); } });
  // ---------- пуска се само докато табът „Свят“ се вижда (лимитът е 2 връзки на човек)
  const want = () => (window.amsShown ? window.amsShown('world') : root.classList.contains('on')) && !document.hidden;
  const tick = () => { if (want()) { open(); paint(); } else close(); };
  new MutationObserver(tick).observe(root, { attributes: true, attributeFilter: ['class'] }); addEventListener('ams-view', tick); document.addEventListener('visibilitychange', tick); addEventListener('ams-theme', paint);
  new ResizeObserver(() => { paint(); }).observe(box);
  setInterval(() => { if (want()) { liveLine(); if (Date.now() - restAt > 60e3) subscribe(); } }, 1000);
  setInterval(() => { const old = Date.now() - 2 * 3600e3; for (const [k, s] of SH) if ((!s.t || s.t < old) && !(sel && sel.id === k)) SH.delete(k); }, 300e3);   // корабите, които не са се обаждали 2 часа, излизат
  window.amsShips = { get n() { return SH.size; }, get sel() { return sel && { id: sel.id, name: sel.info && sel.info.name, track: sel.tr ? sel.tr.pts.length : null, follow: sel.follow, only: sel.only }; }, get view() { return { ...view }; }, select, get live() { return $('shlive').textContent; } };   // за проверките
  regOn(); tick(); if (view.sel) select(view.sel);
}
}
