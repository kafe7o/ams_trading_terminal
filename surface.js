// AMS терминал - IV повърхност: волатилността на опциите по делта и падеж, като 3D повърхност.
// Влачиш, за да я въртиш; след клик върху нея колелцето приближава. Без външни библиотеки.
{
const cv = document.getElementById('surf');
if (cv) {
  const ctx = cv.getContext('2d'), tip = document.getElementById('surftip');
  let D = null, yaw = -0.62, pitch = 0.42, zoom = 1, armed = false, drag = null, hot = null, pts = [];
  // blue (cheap options) -> green -> yellow -> red (expensive)
  const STOPS = [[0, 28, 60, 255], [0.25, 0, 170, 255], [0.5, 20, 210, 140], [0.75, 250, 215, 50], [1, 255, 60, 40]];
  const color = (t, a) => { t = Math.max(0, Math.min(1, t)); let i = 1; while (i < STOPS.length - 1 && t > STOPS[i][0]) i++;
    const p = STOPS[i - 1], q = STOPS[i], f = (t - p[0]) / (q[0] - p[0] || 1), c = k => Math.round(p[k] + (q[k] - p[k]) * f); return `rgba(${c(1)},${c(2)},${c(3)},${a == null ? 1 : a})`; };
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); pts = [];
    if (!D || D.z.length < 2) { ctx.fillStyle = amsC('mute'); ctx.font = '13px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(D ? 'Няма достатъчно падежи с данни' : 'Зареждане…', W / 2, H / 2); return; }
    const nx = D.xs.length, ny = D.z.length, zh = 0.95, sc = Math.min(W * 0.33, H * 0.45) * zoom, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // x: delta (left puts, right calls), y: expiry (near in front), z: IV
    const P = (x, y, z) => { const X = x * cy - y * sy, Y = x * sy + y * cy; return [W / 2 + X * sc, H * 0.5 + (Y * sp - (z - zh / 2) * cp) * sc, Y * cp + z * sp]; };
    const gx = j => -1 + 2 * j / (nx - 1), gy = i => (-1 + 2 * i / (ny - 1)) * 0.8, gz = v => (v - D.lo) / (D.hi - D.lo || 1) * zh;
    const line = (a, b, st, w) => { ctx.strokeStyle = st; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
    // the box: floor grid and the vertical IV scale at the corner that is furthest back
    const corners = [[-1, -0.8], [1, -0.8], [1, 0.8], [-1, 0.8]], back = corners.map(c => P(c[0], c[1], 0)[2]), bi = back.indexOf(Math.min(...back));
    for (let j = 0; j < nx; j++) line(P(gx(j), -0.8, 0), P(gx(j), 0.8, 0), amsA('w', .07));
    for (let i = 0; i < ny; i++) line(P(-1, gy(i), 0), P(1, gy(i), 0), amsA('w', .07));
    for (let c = 0; c < 4; c++) line(P(corners[c][0], corners[c][1], 0), P(corners[(c + 1) % 4][0], corners[(c + 1) % 4][1], 0), amsA('w', .28));
    const bc = corners[bi]; line(P(bc[0], bc[1], 0), P(bc[0], bc[1], zh), amsA('w', .28));
    ctx.font = '10.5px "JetBrains Mono", ui-monospace, monospace'; ctx.fillStyle = amsC('mute'); ctx.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) { const v = D.lo + (D.hi - D.lo) * k / 4, p = P(bc[0], bc[1], zh * k / 4); line(p, [p[0] - 5, p[1]], amsA('w', .28)); ctx.textAlign = 'right'; ctx.fillText(Math.round(v) + '%', p[0] - 8, p[1]); }
    // the surface: quads drawn from the back to the front
    const V = []; for (let i = 0; i < ny; i++) { V.push([]); for (let j = 0; j < nx; j++) { const p = P(gx(j), gy(i), gz(D.z[i][j])); V[i].push(p); pts.push({ i, j, x: p[0], y: p[1] }); } }
    const Q = []; for (let i = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++) { const a = V[i][j], b = V[i][j + 1], c = V[i + 1][j + 1], d = V[i + 1][j];
      Q.push({ a, b, c, d, dep: (a[2] + b[2] + c[2] + d[2]) / 4, v: (D.z[i][j] + D.z[i][j + 1] + D.z[i + 1][j + 1] + D.z[i + 1][j]) / 4 }); }
    Q.sort((p, q) => p.dep - q.dep);
    for (const q of Q) { ctx.beginPath(); ctx.moveTo(q.a[0], q.a[1]); ctx.lineTo(q.b[0], q.b[1]); ctx.lineTo(q.c[0], q.c[1]); ctx.lineTo(q.d[0], q.d[1]); ctx.closePath();
      ctx.fillStyle = color((q.v - D.lo) / (D.hi - D.lo || 1), 0.94); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 0.6; ctx.stroke(); }
    // labels: delta along the edge nearest to the eye, expiries along the nearest side
    const fy = P(0, 0.8, 0)[2] > P(0, -0.8, 0)[2] ? 0.8 : -0.8, fx = P(1, 0, 0)[2] > P(-1, 0, 0)[2] ? 1 : -1, out = (p, q, d) => { const dx = p[0] - q[0], dy = p[1] - q[1], n = Math.hypot(dx, dy) || 1; return [p[0] + dx / n * d, p[1] + dy / n * d]; };
    ctx.fillStyle = amsC('body'); ctx.textAlign = 'center';
    for (let j = 0; j < nx; j++) { if (!D.xl[j]) continue; const p = P(gx(j), fy, 0), o = out(p, P(gx(j), 0, 0), 16); ctx.fillText(D.xl[j], o[0], o[1]); }
    const step = Math.max(1, Math.ceil(ny / 7)); ctx.textAlign = fx * cy > 0 ? 'left' : 'right';
    for (let i = 0; i < ny; i += step) { const p = P(fx, gy(i), 0), o = out(p, P(0, gy(i), 0), 10); ctx.fillText(D.yl[i], o[0], o[1]); }
    if (hot) { const p = V[hot.i][hot.j]; ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, 6.3); ctx.fillStyle = amsC('ink'); ctx.fill(); ctx.strokeStyle = amsC('bg'); ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { armed = true; drag = { x: e.clientX, y: e.clientY, yaw, pitch }; cv.setPointerCapture(e.pointerId); cv.classList.add('grab'); });
  cv.addEventListener('pointermove', e => {
    if (drag) { yaw = drag.yaw + (e.clientX - drag.x) * 0.008; pitch = Math.max(0.08, Math.min(1.35, drag.pitch + (e.clientY - drag.y) * 0.006)); hot = null; if (tip) tip.hidden = true; draw(); return; }
    if (!D) return; const [mx, my] = at(e); let best = null, bd = 26 * 26; for (const p of pts) { const d = (p.x - mx) ** 2 + (p.y - my) ** 2; if (d < bd) { bd = d; best = p; } }
    const was = hot; hot = best; if ((was && was.i) !== (hot && hot.i) || (was && was.j) !== (hot && hot.j)) draw();
    if (tip) { tip.hidden = !hot; if (hot) { tip.innerHTML = `<b>${D.z[hot.i][hot.j].toFixed(1).replace('.', window.amsDec || ',')}%</b> ${D.xn[hot.j]} · падеж ${D.yl[hot.i]}`; tip.style.left = Math.min(cv.clientWidth - 190, Math.max(6, hot.x + 12)) + 'px'; tip.style.top = Math.max(6, hot.y - 34) + 'px'; } } });
  const up = () => { drag = null; cv.classList.remove('grab'); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (drag) return; armed = false; hot = null; if (tip) tip.hidden = true; draw(); });
  cv.addEventListener('wheel', e => { if (!armed) return; e.preventDefault(); zoom = Math.max(0.6, Math.min(2.4, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); draw(); }, { passive: false });   // the page scrolls as usual until you click the surface
  document.addEventListener('click', e => { const b = e.target.closest('[data-surf]'); if (!b) return; const a = b.dataset.surf;
    if (a === 'in') zoom = Math.min(2.4, zoom * 1.15); else if (a === 'out') zoom = Math.max(0.6, zoom / 1.15); else { yaw = -0.62; pitch = 0.42; zoom = 1; } draw(); });
  new ResizeObserver(draw).observe(cv);
  window.amsSurface = { set(d) { D = d; draw(); }, draw }; addEventListener('ams-theme', draw);
  draw();
}
}
