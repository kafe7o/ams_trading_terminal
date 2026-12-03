// AMS терминал - логин за облачния сайт и данните на всеки акаунт.
// Акаунтите идват от настройките на Render (Environment): AMS_USER1 = имейл_или_име:парола, AMS_USER2 = също. Не стоят в кода.
// Данните на акаунта (позиции, рисунки, настройки, дневник) се пазят в Upstash Redis, ако са зададени
// UPSTASH_REDIS_REST_URL и UPSTASH_REDIS_REST_TOKEN; иначе само в паметта на сървъра (до рестарт).
'use strict';
const crypto = require('crypto');

const USERS = new Map(), NAMES = new Map();
for (const k of ['AMS_USER1', 'AMS_USER2']) {
  const s = (process.env[k] || '').trim(), i = s.indexOf(':');
  if (i > 0 && s.length > i + 1) { USERS.set(s.slice(0, i).trim().toLowerCase(), s.slice(i + 1)); NAMES.set(s.slice(0, i).trim().toLowerCase(), s.slice(0, i).trim()); }   // the name may be an e-mail or a username; capital letters do not matter when signing in
}
const enabled = USERS.size > 0;
const SECRET = crypto.createHash('sha256').update('ams|' + (process.env.AMS_SECRET || '') + '|' + [...USERS].map(u => u.join(':')).join('|')).digest();   // a new password signs everyone out
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const h = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(h(a), h(b));
const DAYS = 30, COOKIE = 'ams_s';

function check(user, pass) {
  user = String(user || '').trim().toLowerCase();
  const p = USERS.get(user), ok = same(pass == null ? '' : pass, p == null ? crypto.randomBytes(9).toString('hex') : p);   // same work whether the name exists or not
  return p != null && ok ? user : null;
}
const token = user => { const b = Buffer.from(JSON.stringify({ u: user, e: Date.now() + DAYS * 864e5 })).toString('base64url'); return b + '.' + sign(b); };
function who(req) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)')); if (!m) return null;
  const [b, sig] = m[1].split('.'); if (!b || !sig || !same(sig, sign(b))) return null;
  try { const o = JSON.parse(Buffer.from(b, 'base64url').toString()); return o.e > Date.now() && USERS.has(o.u) ? o.u : null; } catch (e) { return null; }
}
const setCookie = (res, v, age) => res.setHeader('set-cookie', `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`);

// wrong passwords: 5 tries per address, then a 15 minute pause
const tries = new Map();
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const locked = ip => { const t = tries.get(ip); return t && t.until > Date.now() ? Math.ceil((t.until - Date.now()) / 60e3) : 0; };
function fail(ip) { const t = tries.get(ip) || { n: 0, until: 0 }; t.n++; if (t.n >= 5) { t.until = Date.now() + 15 * 60e3; t.n = 0; } tries.set(ip, t); if (tries.size > 5000) tries.clear(); }

const PAGE = msg => `<!doctype html><html lang="bg"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<link rel="icon" type="image/png" href="/favicon.png"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#0a0a0a"><link rel="apple-touch-icon" href="/apple-icon.png"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="apple-mobile-web-app-title" content="AMS"><script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))</script><title>Вход · AMS терминал</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#0a0a0a;--line:#212327;--line2:#2c2f34;--ink:#f2f3f5;--body:#dadbdf;--mute:#7d8187;--acc:#ff7a17;--dn:#f6465d;--mono:"JetBrains Mono",ui-monospace,Consolas,monospace;--sans:Inter,system-ui,"Segoe UI",Roboto,sans-serif}
*{box-sizing:border-box}html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--body);font:14px/1.5 var(--sans);display:grid;grid-template-columns:minmax(0,1.15fr) minmax(340px,440px);-webkit-font-smoothing:antialiased}
.art{position:relative;overflow:hidden;border-right:1px solid var(--line);background:radial-gradient(900px 500px at 20% 110%,rgba(255,122,23,.10),transparent 60%),#0b0b0c}
.art svg{position:absolute;inset:0;width:100%;height:100%}
.art .tag{position:absolute;left:40px;bottom:36px;font:12px var(--mono);color:var(--mute);letter-spacing:.04em}
.art .tag b{display:block;font:600 26px/1.2 var(--sans);color:var(--ink);letter-spacing:-.01em;margin-bottom:6px}
main{display:grid;align-content:center;padding:40px clamp(24px,5vw,48px)}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-weight:600;font-size:15px;margin-bottom:44px}
h1{margin:0 0 6px;font:600 24px/1.2 var(--sans);color:var(--ink);letter-spacing:-.01em}
p.sub{margin:0 0 26px;color:var(--mute)}
label{display:block;font-size:12px;color:var(--mute);margin:0 0 6px}
input{width:100%;height:44px;padding:0 13px;margin:0 0 16px;background:#0d0e10;border:1px solid var(--line2);border-radius:9px;color:var(--ink);font:15px var(--sans);transition:border-color .15s,box-shadow .15s}
input:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(255,122,23,.18)}
button{width:100%;height:46px;margin-top:6px;border:0;border-radius:9px;background:var(--acc);color:#0a0a0a;font:600 15px var(--sans);cursor:pointer;transition:filter .15s,transform .05s}
button:hover{filter:brightness(1.08)}button:active{transform:translateY(1px)}button:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.pw{position:relative}.pw input{padding-right:48px}.eye{position:absolute;right:6px;top:6px;width:34px;height:32px;margin:0;padding:0;display:grid;place-items:center;background:transparent;color:var(--mute);border-radius:7px}.eye:hover{filter:none;color:var(--ink);background:rgba(255,255,255,.06)}.eye:active{transform:none}.eye .i-off,.eye[aria-pressed=true] .i-on{display:none}.eye[aria-pressed=true] .i-off{display:block}.eye[aria-pressed=true]{color:var(--acc)}
.err{margin:0 0 18px;padding:10px 12px;border:1px solid rgba(246,70,93,.5);border-radius:9px;background:rgba(246,70,93,.08);color:#ff9aa7;font-size:13px}
.foot{margin-top:28px;font:11.5px var(--mono);color:var(--mute)}
@media(max-width:820px){body{grid-template-columns:1fr;grid-template-rows:150px 1fr}.art{border-right:0;border-bottom:1px solid var(--line)}.art .tag{display:none}main{align-content:start;padding-top:6vh}}
@media(prefers-reduced-motion:no-preference){.art .ln{stroke-dasharray:1;stroke-dashoffset:1;animation:d 2s .25s linear forwards}@keyframes d{to{stroke-dashoffset:0}}
.art .cd{transform-box:fill-box;transform-origin:center;transform:scaleY(0);opacity:0;animation:c .55s calc(.2s + var(--i) * 90ms) cubic-bezier(.2,.8,.2,1) forwards}@keyframes c{to{transform:scaleY(1);opacity:1}}}
</style></head><body>
<div class="art" aria-hidden="true"><svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice">
<g stroke="#17181b" stroke-width="1">${[1, 2, 3, 4, 5].map(i => `<path d="M0 ${i * 100}H800"/>`).join('')}${[1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M${i * 100} 0V600"/>`).join('')}</g>
<g>${[[60, 392, 430, 380, 446, 1], [100, 404, 372, 360, 420, 0], [140, 372, 398, 362, 410, 1], [180, 398, 344, 330, 404, 0], [220, 344, 362, 336, 376, 1], [260, 362, 318, 306, 368, 0], [300, 318, 300, 284, 330, 0], [340, 300, 330, 290, 340, 1], [380, 330, 276, 262, 336, 0], [420, 276, 290, 262, 302, 1], [460, 290, 240, 226, 296, 0], [500, 240, 256, 228, 270, 1], [540, 256, 206, 196, 262, 0], [580, 206, 222, 194, 236, 1], [620, 222, 176, 162, 228, 0], [660, 176, 150, 138, 186, 0], [700, 150, 168, 140, 180, 1], [740, 168, 126, 112, 174, 0]]
  .map(([x, o, c, hi, lo, dn], i) => `<g class="cd" style="--i:${i}"><path d="M${x} ${hi}V${lo}" stroke="${dn ? '#f6465d' : '#0ecb81'}" stroke-width="1.5" opacity=".55"/><rect x="${x - 9}" y="${Math.min(o, c)}" width="18" height="${Math.abs(o - c)}" fill="${dn ? '#f6465d' : '#0ecb81'}" opacity=".55"/></g>`).join('')}</g>
<path class="ln" pathLength="1" d="M20 430C120 420 160 380 240 366S360 330 420 300S520 250 580 226S700 170 790 128" fill="none" stroke="#ff7a17" stroke-width="2"/></svg>
<div class="tag"><b>AMS терминал</b>BTCUSDT.P · бот · книга на живо · опции · макро</div></div>
<main>
<div class="brand"><svg width="40" height="40" viewBox="0 0 30 30" aria-hidden="true"><defs><clipPath id="lg"><circle cx="15" cy="15" r="11.7"/></clipPath></defs><circle cx="15" cy="15" r="11.7" fill="#0d0d0d"/><image href="/logo.png" x="3.3" y="3.3" width="23.4" height="23.4" clip-path="url(#lg)" preserveAspectRatio="xMidYMid slice"/><circle cx="15" cy="15" r="13" fill="none" stroke="#2c2f34" stroke-width="1.6"/><path d="M15 2a13 13 0 0 1 12.4 9" fill="none" stroke="#ff7a17" stroke-width="1.6" stroke-linecap="round"/></svg>AMS терминал</div>
<h1>Вход</h1><p class="sub">Влез с имейла или потребителското име и паролата си.</p>
${msg ? `<p class="err" role="alert">${msg}</p>` : ''}
<form method="post" action="/login" autocomplete="on">
<label for="u">Имейл или потребителско име</label><input id="u" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
<label for="p">Парола</label><div class="pw"><input id="p" name="pass" type="password" autocomplete="current-password" required><button type="button" class="eye" id="eye" aria-controls="p" aria-pressed="false" aria-label="Покажи паролата" title="Покажи паролата"><svg class="i-on" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="i-off" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg></button></div>
<button type="submit">Влез</button></form>
<p class="foot">Достъпът е само за поканени акаунти.</p>
</main><script>(function(){var b=document.getElementById("eye"),p=document.getElementById("p");if(!b||!p)return;b.addEventListener("click",function(){var on=p.type==="password";p.type=on?"text":"password";b.setAttribute("aria-pressed",on);var t=on?"Скрий паролата":"Покажи паролата";b.title=t;b.setAttribute("aria-label",t);var e=p.value.length;p.focus();try{p.setSelectionRange(e,e)}catch(x){}});p.form&&p.form.addEventListener("submit",function(){p.type="password"})})();</script><script>try{if((JSON.parse(localStorage.getItem("ams_ui")||"{}")||{}).lang==="en"){var M={"Вход":"Sign in","Влез с имейла или потребителското име и паролата си.":"Sign in with your email or username and password.","Имейл или потребителско име":"Email or username","Парола":"Password","Влез":"Sign in","Достъпът е само за поканени акаунти.":"Access is for invited accounts only.","AMS терминал":"AMS terminal","BTCUSDT.P · бот · книга на живо · опции · макро":"BTCUSDT.P · bot · live book · options · macro","Грешно име или парола.":"Wrong name or password.","Покажи паролата":"Show password","Скрий паролата":"Hide password"};document.documentElement.lang="en";document.title="Sign in · AMS terminal";var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var k=n.nodeValue.trim();if(M[k])n.nodeValue=n.nodeValue.replace(k,M[k])}}}catch(e){}</script></body></html>`;

function send(res, code, body, headers) { res.writeHead(code, Object.assign({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'same-origin' }, headers)); res.end(body); }
function readBody(req, max) { return new Promise((ok, bad) => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { req.destroy(); bad(new Error('too big')); } }); req.on('end', () => ok(b)); req.on('error', bad); }); }

async function loginRoute(req, res) {
  if (!enabled) return send(res, 503, PAGE('Входът още не е настроен. Акаунтите се задават в настройките на сървъра (Render → Environment: AMS_USER1 и AMS_USER2).'));   // locked for everyone until the owner sets the accounts
  const ip = ipOf(req);
  if (req.method !== 'POST') { if (who(req)) return send(res, 302, '', { location: '/' }); return send(res, 200, PAGE(locked(ip) ? `Твърде много грешни опити. Пробвай пак след ${locked(ip)} мин.` : '')); }
  const wait = locked(ip); if (wait) return send(res, 429, PAGE(`Твърде много грешни опити. Пробвай пак след ${wait} мин.`));
  let q; try { q = new URLSearchParams(await readBody(req, 4000)); } catch (e) { return send(res, 400, PAGE('Нещо се обърка. Пробвай пак.')); }
  const user = check(q.get('user'), q.get('pass'));
  if (!user) { fail(ip); await new Promise(r => setTimeout(r, 500)); const w = locked(ip); return send(res, 401, PAGE(w ? `Твърде много грешни опити. Пробвай пак след ${w} мин.` : 'Грешен имейл, име или парола.')); }
  tries.delete(ip); setCookie(res, token(user), DAYS * 86400); send(res, 302, '', { location: '/' });
}
function logoutRoute(res) { setCookie(res, '', 0); send(res, 302, '', { location: '/login' }); }

// ---------- per-account data ----------
const KV = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? { url: process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, ''), head: { authorization: 'Bearer ' + process.env.UPSTASH_REDIS_REST_TOKEN } } : null;
const KEYS = ['ams_pos', 'ams_draw', 'ams_draw_opts', 'ams_set', 'ams_ov', 'ams_journal', 'ams_ivref', 'ams-vela', 'ams_alerts', 'ams_whale', 'ams_pins', 'ams_ui', 'ams_ind', 'ams_pine', 'ams_indfav', 'ams_tfpins', 'ams_winh', 'ams_sym', 'ams_symfav', 'ams_draw_x', 'ams_pos_x'];   // what belongs to the account; the rest stays per device
const mem = new Map();
async function loadState(user) {
  if (mem.has(user)) return mem.get(user);
  let st = { rev: 0, k: {} };
  if (KV) { const r = await fetch(`${KV.url}/get/ams:state:${encodeURIComponent(user)}`, { headers: KV.head }); if (!r.ok) throw new Error('хранилище ' + r.status); const j = await r.json(); if (j.result) st = JSON.parse(j.result); }
  mem.set(user, st); return st;
}
async function saveState(user, k, by) {
  const cur = await loadState(user).catch(() => ({ rev: 0, k: {} })), clean = {}; let size = 0;
  for (const key of KEYS) if (typeof k[key] === 'string' && k[key].length <= 400e3) { clean[key] = k[key]; size += k[key].length; }
  if (size > 1e6) throw new Error('твърде много данни');
  const st = { rev: (cur.rev || 0) + 1, t: Date.now(), by: String(by || '').slice(0, 40), k: clean }; mem.set(user, st);
  if (KV) { const r = await fetch(`${KV.url}/set/ams:state:${encodeURIComponent(user)}`, { method: 'POST', headers: KV.head, body: JSON.stringify(st) }); if (!r.ok) throw new Error('хранилище ' + r.status); }
  return st;
}
async function stateRoute(req, res, user) {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  try {
    if (req.method === 'POST') {
      const o = req.headers.origin; if (o && o !== 'https://' + req.headers.host && o !== 'http://' + req.headers.host) return json(403, { error: 'origin' });
      const b = JSON.parse(await readBody(req, 1.3e6)), st = await saveState(user, b.k || {}, b.by);
      return json(200, { ok: true, rev: st.rev, persist: !!KV });
    }
    const st = await loadState(user); json(200, { rev: st.rev || 0, by: st.by || '', k: st.k || {}, persist: !!KV });
  } catch (e) { json(500, { error: String(e.message || e) }); }
}

// a one-minute pass for the server itself: the new version uses it to ask the previous one for its recorded data during a deploy
const selfCookie = () => { const u = [...USERS.keys()][0]; if (!u) return null; const b = Buffer.from(JSON.stringify({ u, e: Date.now() + 60e3 })).toString('base64url'); return COOKIE + '=' + b + '.' + sign(b); };
module.exports = { enabled, who, selfCookie, loginRoute, logoutRoute, stateRoute, loadState, persist: !!KV, KEYS, nameOf: u => NAMES.get(u) || u };
