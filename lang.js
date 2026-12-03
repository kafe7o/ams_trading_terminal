// AMS терминал - език на интерфейса. Българският е оригиналът; при English текстовете се превеждат в движение
// по речника в lang_en.js: всеки текст в страницата, подсказките и надписите, рисувани върху графиките.
// Числата се пазят, както са. Каквото го няма в речника, остава на български.
{
let lang = 'bg'; try { lang = (JSON.parse(localStorage.getItem('ams_ui') || '{}') || {}).lang === 'en' ? 'en' : 'bg'; } catch (e) {}
// in English the numbers are written the English way too (67,244.5 instead of 67 244,5): every number in the terminal is formatted with 'bg-BG', so it is enough to swap the locale here
if (lang === 'en') { const nl = Number.prototype.toLocaleString; Number.prototype.toLocaleString = function (l, o) { return nl.call(this, l === 'bg-BG' ? 'en-US' : l, o); }; }
window.amsDec = lang === 'en' ? '.' : ',';   // for the few numbers written by hand with toFixed
const D = window.AMS_EN || {}, CYR = /[Ѐ-ӿ]/, NUM = /\d+(?:[\s .,:]\d+)*/g, cache = new Map(), missed = new Set();
const collect = /[?&]langcollect/.test(location.search);
// a decimal comma written by hand in a Bulgarian text (0,5 · 1,75) becomes a point; 5,600 is already an English thousand and stays
const enNum = x => lang === 'en' && /^\d+,\d+$/.test(x) && (!/,\d{3}$/.test(x) || /^0,/.test(x)) ? x.replace(',', '.') : x;
const one = s => {   // one piece of text: as it is, or with its numbers taken out and put back
  if (!CYR.test(s)) return s; let t = D[s]; if (t != null) return t;
  const nums = [], k = s.replace(NUM, m => { nums.push(m); return '{' + (nums.length - 1) + '}'; }); t = D[k];
  if (t != null) return t.replace(/\{(\d+)\}/g, (_, i) => nums[+i] == null ? '' : enNum(nums[+i]));
  // the live book, the whales and the options of another contract: the same sentences with its unit in the place of BTC
  if (!s.includes(' BTC')) for (const u of [window.amsUnit, window.amsOptUnit]) if (u && u !== 'BTC' && !/^\d+$/.test(u) && s.includes(' ' + u)) { const r = one(s.split(' ' + u).join(' BTC')); if (r != null) return r.split(' BTC').join(' ' + u); }
  return null;
};
const SEPS = [' · ', ' | ', ' / ', '; ', ': '], norm = s => { const nums = []; return s.replace(NUM, x => { nums.push(x); return '{' + (nums.length - 1) + '}'; }); };
function piece(s, d) {   // a text that is several parts joined by a separator is translated part by part; what the dictionary lacks stays as it is
  if (!CYR.test(s)) return [s, true]; const w = one(s); if (w != null) return [w, true];
  if (d < 4) for (const sep of SEPS) { if (!s.includes(sep)) continue; let any = false, all = true;
    const out = s.split(sep).map(p => { const lead = /^\s*/.exec(p)[0], tail = /\s*$/.exec(p)[0], c = p.trim(); if (!c) return p; const [r, ok] = piece(c, d + 1); if (ok && r !== c) any = true; if (!ok) all = false; return lead + r + tail; });
    return [out.join(sep), all && any ? true : (any ? 'part' : false)]; }
  if (collect) missed.add(norm(s)); return [s, false];
}
function tr(s) {
  if (s == null || !CYR.test(s)) return null; const hit = cache.get(s); if (hit !== undefined) return hit;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), [out, ok] = piece(m[2], 0), res = ok && out !== m[2] ? m[1] + out + m[3] : null;
  if (cache.size > 6000) cache.clear(); cache.set(s, res); return res;
}
window.amsLang = lang; window.T = s => lang === 'en' ? (tr(String(s)) || s) : s; window.amsLangMiss = () => [...missed];
if (lang === 'en' || collect) {
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'], mine = new WeakMap();
  const text = n => { const v = n.nodeValue, par = n.parentNode; if (!v || mine.get(n) === v || (par && (/^(SCRIPT|STYLE|TEXTAREA|PRE)$/.test(par.tagName) || (par.closest && par.closest('pre'))))) return; const t = tr(v); if (t != null && t !== v) { mine.set(n, t); if (lang === 'en') n.nodeValue = t; } };
  const attrs = el => { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && CYR.test(v)) { const t = tr(v); if (t != null && lang === 'en') el.setAttribute(a, t); } } };
  const walk = root => { if (root.nodeType === 3) return text(root); if (root.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|PRE)$/.test(root.tagName) || root.closest('pre')) return;   // code in the editor is never translated attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && /^(SCRIPT|STYLE|TEXTAREA|PRE)$/.test(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) text(n); else attrs(n); } };
  walk(document.body); if (CYR.test(document.title)) { const t = tr(document.title); if (t && lang === 'en') document.title = t; }
  new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attrs(m.target); else for (const n of m.addedNodes) walk(n); } })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const td = Object.getOwnPropertyDescriptor(Document.prototype, 'title'); if (td && td.set) Object.defineProperty(document, 'title', { get() { return td.get.call(this); }, set(v) { td.set.call(this, lang === 'en' ? (tr(String(v)) || v) : v); }, configurable: true });
  // texts drawn on canvases (the chart's own labels, the live book, the whales, the IV surface)
  const P = CanvasRenderingContext2D.prototype, ft = P.fillText, mt = P.measureText, cv = s => typeof s === 'string' && CYR.test(s) ? (tr(s) || s) : s;
  if (lang === 'en') { P.fillText = function (s, ...a) { return ft.call(this, cv(s), ...a); }; P.measureText = function (s) { return mt.call(this, cv(s)); }; }
  else { P.fillText = function (s, ...a) { if (typeof s === 'string') tr(s); return ft.call(this, s, ...a); }; }
}
document.documentElement.classList.remove('i18n-wait'); if (lang === 'en') document.documentElement.lang = 'en';
}
