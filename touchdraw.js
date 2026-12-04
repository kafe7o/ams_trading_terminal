// AMS терминал - рисуване с пръст като в приложението на TradingView: избереш ли инструмент (линия, фибоначи, лонг/шорт позиция...),
// в средата на графиката излиза кръстче с цена. Плъзгаш пръста където и да е - кръстчето се мести със същото разстояние,
// без пръстът да го закрива. Тап поставя точката там, където е кръстчето. Мишката си работи както преди.
{
const host = document.getElementById('chart'), A = () => window.ams;
const el = document.createElement('div'); el.className = 'tcx'; el.hidden = true;
el.innerHTML = '<i class="tcx-h"></i><i class="tcx-v"></i><span class="tcx-p"></span><span class="tcx-hint">Мести с пръст · тап = постави</span>';   // the plain cross, no dot in the middle
host.appendChild(el);
const [hl, vl, tag] = ['.tcx-h', '.tcx-v', '.tcx-p'].map(s => el.querySelector(s));
let cx = null, cy = null, touch = null, shown = false, pad = matchMedia('(pointer:coarse)').matches;
// is a drawing tool or the position tool waiting for points? (freehand brush keeps drawing under the finger)
const active = () => { if (window.amsPosMode && window.amsPosMode()) return true; const d = window.amsDrawTool && window.amsDrawTool(); return !!(d && !d.pointer && d.n > 0); };
const pane = () => { try { return { w: A().chart.timeScale().width(), h: A().chart.panes()[0].getHeight() }; } catch (e) { return { w: host.clientWidth - 60, h: host.clientHeight }; } };
const fire = (type, btn) => { const r = host.getBoundingClientRect(); host.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: r.left + cx, clientY: r.top + cy, pointerType: 'mouse', pointerId: 77, isPrimary: true, button: btn, buttons: btn === 0 ? 1 : 0 })); };
function paint() {
  const P = pane(); cx = Math.max(2, Math.min(P.w - 2, cx)); cy = Math.max(2, Math.min(P.h - 2, cy));
  hl.style.cssText = `top:${cy}px;width:${P.w}px`; vl.style.cssText = `left:${cx}px;height:${P.h}px`;
  const p = A() && A().candles ? A().candles.coordinateToPrice(cy) : null; tag.textContent = p == null ? '' : A().fmt(p, p < 10 ? 4 : p < 1000 ? 2 : 1); tag.style.cssText = `top:${cy}px;left:${P.w}px`;
  fire('pointermove', -1);   // a line being drawn follows the crosshair
}
function show(on) {
  if (on === shown) return; shown = on; el.hidden = !on;
  if (on) { const P = pane(); if (cx == null) { cx = P.w / 2; cy = P.h / 2; } A().chart.applyOptions({ handleScroll: false, handleScale: false }); paint(); }
  else { touch = null; A() && A().chart.applyOptions({ handleScroll: true, handleScale: true }); }
}
// the chart takes the finger from the moment a tool is picked or a drawing/position is selected (its bar is on top), before the
// first touch: a gesture that starts while the browser may still scroll the page gets cancelled by it, and nothing moves.
// Nothing selected: the page scrolls as usual.
let held = false;
setInterval(() => { const act = active() && !!(A() && A().ovX), hold = act || !!host.querySelector('.drawsel:not([hidden])');
  if (hold !== held || (hold && host.style.touchAction !== 'none')) { held = hold; host.style.touchAction = hold ? 'none' : ''; }
  show(pad && act); }, 150);   // the tool is picked or finished elsewhere (toolbar, position buttons)
host.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || !active() || (e.target.closest && e.target.closest('.drawsel,.drawbar,.dfly,button,input'))) return;
  pad = true; show(true); e.stopImmediatePropagation(); e.preventDefault();
  touch = { id: e.pointerId, x: e.clientX, y: e.clientY, cx, cy, moved: 0 }; try { host.setPointerCapture(e.pointerId); } catch (_) {}
}, true);
host.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !touch || e.pointerId !== touch.id) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y; touch.moved = Math.max(touch.moved, Math.hypot(dx, dy));
  cx = touch.cx + dx; cy = touch.cy + dy; paint();
}, true);
const up = e => {
  if (e.pointerType !== 'touch' || !touch || e.pointerId !== touch.id) return;
  e.stopImmediatePropagation(); e.preventDefault(); const tap = e.type === 'pointerup' && touch.moved < 8; touch = null;   // a cancelled gesture is not a tap
  if (tap && active()) { fire('pointerdown', 0); fire('pointerup', 0); setTimeout(() => { if (!active()) show(false); else paint(); }, 0); }   // a tap puts the point at the crosshair
};
host.addEventListener('pointerup', up, true); host.addEventListener('pointercancel', up, true);
}
