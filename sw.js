// AMS като приложение. Нищо не се пази в кеш: всичко идва на живо от сървъра.
// Само ако няма интернет, вместо грешката на браузъра се показва кратка страница, която сама опитва пак.
const OFF = `<!doctype html><html lang="bg"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AMS · няма връзка</title>
<style>html,body{margin:0;height:100%;background:#0a0a0a;color:#dadbdf;font:15px/1.5 system-ui,sans-serif}main{height:100%;display:grid;place-content:center;text-align:center;gap:14px;padding:24px}
img{width:72px;height:72px;margin:0 auto;border-radius:16px}b{color:#f2f3f5;font-size:18px}button{font:inherit;color:#0a0a0a;background:#f2f3f5;border:0;border-radius:999px;padding:9px 20px;cursor:pointer}</style></head>
<body><main><img src="/icon-192.png" alt=""><b>Няма връзка със сървъра</b><span>Провери интернета. Ще опитам пак сам, щом се върне.</span><button onclick="location.reload()">Опитай пак</button></main>
<script>addEventListener('online',()=>location.reload());setInterval(()=>fetch('/ping',{cache:'no-store'}).then(r=>r.ok&&location.reload()).catch(()=>{}),15000)</script></body></html>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;   // данните, графиките и потоците минават директно, без намеса
  e.respondWith(fetch(e.request).catch(() => new Response(OFF, { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
