// AMS терминал - „?“ в долния десен ъгъл на картите: обиколка върху самата карта. Всичко наоколо потъмнява,
// частта, за която се говори, се огражда, а до нея излиза картичка с обяснение, картинка и стойността в момента.
// Стъпките са описани в HELP по карта; ред, който в момента го няма (няма данни), се прескача сам.
{
const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const row = name => sec => [...sec.querySelectorAll('.f')].find(f => (f.querySelector('.n')?.firstChild?.textContent || '').trim().startsWith(name));
const now = name => sec => { const r = row(name)(sec); if (!r) return ''; const v = r.querySelector('.v')?.textContent || '', w = r.querySelector('.w')?.textContent || '', t = r.querySelector('.tag'); return `<div class="hnow"><span>Сега</span><b>${esc(v)}</b>${t ? `<i class="tag ${t.classList.contains('L') ? 'L' : t.classList.contains('S') ? 'S' : 'N'}">${esc(t.textContent)}</i>` : ''}<em>${esc(w)}</em></div>`; };
const scale = (lo, mid, hi) => `<div class="hscale"><span class="S">${lo}</span><span class="N">${mid}</span><span class="L">${hi}</span></div>`;   // праговете като лента: червено – неутрално – зелено
const BAR = `<svg class="hpic" viewBox="0 0 300 54" role="img" aria-label="Лентата: наляво червено за шорт, надясно зелено за лонг">
  <rect x="10" y="22" width="280" height="6" rx="3" fill="var(--s3)"/><rect x="150" y="22" width="110" height="6" rx="3" fill="var(--up)"/><rect x="95" y="34" width="55" height="6" rx="3" fill="var(--dn)" opacity=".85"/>
  <line x1="150" y1="12" x2="150" y2="46" stroke="var(--mute)" stroke-dasharray="2 2"/><text x="150" y="9" text-anchor="middle" font-size="9" fill="var(--mute)">среда = неутрално</text>
  <text x="290" y="18" text-anchor="end" font-size="9.5" fill="var(--up)">за ЛОНГ →</text><text x="10" y="52" font-size="9.5" fill="var(--dn)">← за ШОРТ</text></svg>`;
const HELP = {
  of: { anchor: 'f-of', title: 'Orderflow: кой натиска', steps: [
    { el: sec => sec, t: 'Какво е тази карта', x: `Шест бързи проверки от фючърсите на Binance: <b>кой натиска пазара в момента</b>, купувачите или продавачите, и <b>колко е претоварена тълпата</b>. Всеки ред сам казва дали помага на лонг или на шорт. Обновява се на минута.` },
    { el: sec => sec.querySelector('.f .tag'), t: 'Етикетът', x: `Казва накъде дърпа показателят:<div class="hchips"><i class="tag L">ЛОНГ</i> подкрепя покачване <i class="tag S">ШОРТ</i> подкрепя спад <i class="tag N">неутр.</i> нищо особено</div><b>„с теб“</b> значи, че е съгласен с посоката, която ботът чака в момента (горе в панела: „Чакаме ЛОНГ“ или „Чакаме ШОРТ“), а <b>„срещу теб“</b> обратното.` },
    { el: sec => sec.querySelector('.f .bar'), t: 'Лентата', x: `${BAR}От средата <b>надясно и зелено</b> е за лонг, <b>наляво и червено</b> за шорт. Колкото по-дълга е, толкова по-силно дърпа. Празна лента значи неутрално.` },
    { el: row('Funding'), t: 'Funding', x: `Плащането между лонговете и шортовете на всеки 8 часа. Когато е високо, лонговете плащат много, т.е. тълпата е натоварена в лонг и често следва изчистване надолу.${scale('над +0,03% → ШОРТ', 'нормално', 'под −0,01% → ЛОНГ')}`, now: now('Funding') },
    { el: row('Отворени позиции'), t: 'Отворени позиции за 24 часа', x: `Колко пари има в отворени договори спрямо вчера. Важното е <b>заедно с цената</b>: ако цената пада, а позициите растат с над 2%, шортовете се трупат и има гориво за отскок нагоре. Ако цената расте и позициите растат, се трупат лонгове. Спад значи, че позициите се затварят.${scale('растат + цената расте → ШОРТ', 'иначе', 'растат + цената пада → ЛОНГ')}`, now: now('Отворени позиции') },
    { el: row('Лонг/шорт сметки'), t: 'Лонг/шорт сметки', x: `Колко сметки в Binance са в лонг срещу тези в шорт. Тук се играе <b>срещу тълпата</b>: когато почти всички са в лонг, няма кой повече да купува.${scale('над 2 → ШОРТ', '0,9–2', 'под 0,9 → ЛОНГ')}`, now: now('Лонг/шорт сметки') },
    { el: row('Големите играчи'), t: 'Големите играчи', x: `Същото, но само за най-големите трейдъри и по размер на позицията, не по брой сметки. Тях <b>следваме</b>: ако големите са в лонг, това е за лонг.${scale('под 0,8 → ШОРТ', '0,8–1,3', 'над 1,3 → ЛОНГ')}`, now: now('Големите играчи') },
    { el: row('Агресивни'), t: 'Агресивни купувачи/продавачи', x: `Пазарните покупки срещу пазарните продажби за последните 4 часа, т.е. кой бърза и плаща цената на момента. Над 1 водят купувачите, под 1 продавачите.${scale('под 0,9 → ШОРТ', '0,9–1,1', 'над 1,1 → ЛОНГ')}`, now: now('Агресивни') },
    { el: row('Книга с поръчки'), t: 'Книга с поръчки ±0,5%', x: `Колко BTC чакат да купят под цената срещу колко чакат да продадат над нея, до 0,5% от цената. Внимание: тези поръчки могат да изчезнат за секунда, затова това е <b>най-слабият</b> от шестте показатели.${scale('продавачите 1,3× повече → ШОРТ', 'балансирана', 'купувачите 1,3× повече → ЛОНГ')}`, now: now('Книга с поръчки') },
    { el: sec => sec.querySelector('.note'), t: 'Колко да им вярваш', x: `Това е картина на пазара в момента, <b>не сигнал за вход</b>. Не са тествани като правила за бота, а Funding го тествахме за 2020–2026 и не подобри резултата. Решенията ги взима ботът по своите правила, а тези показатели само казват дали пазарът е с теб или срещу теб.` },
  ] },
};
// ---------- бутонът „?“
function mount() { for (const [k, h] of Object.entries(HELP)) { const a = $(h.anchor), sec = a && a.closest('section'); if (!sec || sec.querySelector(':scope > .qhelp')) continue;
  sec.classList.add('hashelp'); const b = document.createElement('button'); b.type = 'button'; b.className = 'qhelp'; b.dataset.help = k; b.setAttribute('aria-label', 'Какво е това: ' + h.title); b.title = 'Какво е това?'; b.textContent = '?'; sec.appendChild(b); } }
document.addEventListener('click', e => { const b = e.target.closest('.qhelp'); if (b) { e.preventDefault(); e.stopPropagation(); tour(b.dataset.help, b.closest('section')); } }, true);
// ---------- обиколката
let T = null;
function tour(k, sec) {
  end(); const h = HELP[k]; if (!h || !sec) return; const steps = h.steps.filter(s => { try { return !!s.el(sec); } catch (e) { return false; } }); if (!steps.length) return;
  const wrap = document.createElement('div'); wrap.className = 'htour'; wrap.innerHTML = `<div class="hshade"></div><div class="hring"></div><div class="hcard" role="dialog" aria-modal="true" aria-labelledby="hct"></div>`; document.body.appendChild(wrap);
  T = { k, sec, steps, i: 0, wrap, ring: wrap.querySelector('.hring'), card: wrap.querySelector('.hcard'), back: document.activeElement };
  wrap.querySelector('.hshade').addEventListener('click', end); show(0); requestAnimationFrame(() => wrap.classList.add('on'));
}
function show(i) {
  if (!T) return; T.i = Math.max(0, Math.min(T.steps.length - 1, i)); const s = T.steps[T.i], el = s.el(T.sec); if (!el) return end();
  const big = el === T.sec; el.scrollIntoView({ block: big ? 'start' : 'center', behavior: 'smooth' });
  const n = T.steps.length, dots = T.steps.map((_, j) => `<i class="${j === T.i ? 'on' : ''}"></i>`).join('');
  T.card.innerHTML = `<div class="hch"><span class="hst">${T.i + 1} / ${n}</span><button type="button" class="hx" aria-label="Затвори">×</button></div><h3 id="hct">${s.t}</h3><div class="hx2">${s.x}</div>${s.now ? s.now(T.sec) : ''}
    <div class="hcf"><div class="hdots">${dots}</div><button type="button" class="tf hb" ${T.i ? '' : 'disabled'}>← Назад</button><button type="button" class="tf on hn">${T.i === n - 1 ? 'Готово' : 'Напред →'}</button></div>`;
  T.card.querySelector('.hx').onclick = end; T.card.querySelector('.hb').onclick = () => show(T.i - 1); T.card.querySelector('.hn').onclick = () => T.i === n - 1 ? end() : show(T.i + 1);
  T.card.querySelector('.hn').focus({ preventScroll: true });
  place(); clearTimeout(T.pt); T.pt = setTimeout(place, 380); setTimeout(place, 700);   // след плавното скролване
}
function place() {
  if (!T) return; const el = T.steps[T.i].el(T.sec); if (!el) return; const r = el.getBoundingClientRect(), pad = 7, W = innerWidth, H = innerHeight;
  Object.assign(T.ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
  const c = T.card, cw = c.offsetWidth, ch = c.offsetHeight, phone = W < 640;
  if (phone) { c.style.left = '10px'; c.style.right = '10px'; const below = r.bottom + pad + 12, above = r.top - pad - 12 - ch; c.style.top = (below + ch < H - 8 ? below : above > 8 ? above : H - ch - 10) + 'px'; c.dataset.side = ''; return; }
  c.style.right = 'auto'; let left = r.right + pad + 16, top = r.top; let side = 'right';
  if (left + cw > W - 12) { left = r.left - pad - 16 - cw; side = 'left'; }
  if (left < 12) { left = Math.min(W - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2)); top = r.bottom + pad + 14; side = 'below'; if (top + ch > H - 12) { top = r.top - pad - 14 - ch; side = 'above'; } }
  top = Math.max(12, Math.min(H - ch - 12, top)); c.style.left = left + 'px'; c.style.top = top + 'px'; c.dataset.side = side;
}
function end() { if (!T) return; const t = T; T = null; t.wrap.classList.remove('on'); setTimeout(() => t.wrap.remove(), 220); if (t.back && t.back.focus) t.back.focus({ preventScroll: true }); }
addEventListener('keydown', e => { if (!T) return; if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key === 'ArrowRight') { e.preventDefault(); T.i === T.steps.length - 1 ? end() : show(T.i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); show(T.i - 1); } }, true);
addEventListener('resize', place); addEventListener('scroll', place, true);
mount(); new MutationObserver(mount).observe(document.body, { childList: true, subtree: false }); setTimeout(mount, 1500);
window.amsHelp = { tour: k => { const h = HELP[k], a = h && $(h.anchor); if (a) tour(k, a.closest('section')); }, HELP };
}
