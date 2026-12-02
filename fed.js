// AMS терминал - „Очаквания за лихвата“ (таб Макро): какво залага пазарът за лихвата на Фед, прочетено от доходностите
// на американските държавни облигации (FRED). Приближение: точните шансове по заседания са в CME FedWatch.
{
const el = document.getElementById('fedx');
if (el) {
  const num = (v, d = 2) => v.toLocaleString('bg-BG', { minimumFractionDigits: d, maximumFractionDigits: d });
  const last = async id => { const t = await fetch('/m/fred?id=' + id, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('FRED ' + id); return r.text(); });
    const rows = t.trim().split('\n').slice(1).map(l => l.split(',')).filter(r => r[1] && r[1].trim() !== '' && r[1].trim() !== '.' && isFinite(+r[1])); if (!rows.length) throw new Error('FRED ' + id); return { d: rows.at(-1)[0], v: +rows.at(-1)[1] }; };
  let done = false;
  async function load() {
    try { const [ff, m3, m6, y1, y2] = await Promise.all(['DFF', 'DGS3MO', 'DGS6MO', 'DGS1', 'DGS2'].map(last)), H = [['след 3 месеца', m3], ['след 6 месеца', m6], ['след 1 година', y1], ['след 2 години', y2]];
      const say = d => Math.abs(d) < 0.13 ? 'без промяна' : `≈ ${num(Math.abs(d) / 0.25, 1)} ${d < 0 ? 'намаления' : 'вдигания'} по 0,25`, lean = y1.v - ff.v, mx = Math.max(0.5, ...H.map(h => Math.abs(h[1].v - ff.v)));
      el.innerHTML = `<div class="vtop"><b class="vnow">${num(ff.v)}%</b><span class="vchg">лихвата на Фед сега · ${ff.d.split('-').reverse().join('.')}</span></div>` +
        H.map(([n, x]) => { const d = x.v - ff.v; return `<div class="fdr"><span>${n}</span><b>${num(x.v)}%</b><div class="fdb"><i class="${d < 0 ? 'L' : 'S'}" style="width:${Math.abs(d) / mx * 50}%;${d < 0 ? 'right:50%' : 'left:50%'}"></i></div><em class="${Math.abs(d) < 0.13 ? '' : d < 0 ? 'L' : 'S'}">${say(d)}</em></div>`; }).join('') +
        `<p class="vsay">${Math.abs(lean) < 0.13 ? 'Пазарът не очаква лихвата да се промени много през следващата година.' : lean < 0 ? `Пазарът залага на <b>по-ниски лихви</b>: за една година с около ${num(Math.abs(lean))} пункта надолу. По-евтините пари обикновено помагат на BTC.` : `Пазарът залага на <b>по-високи лихви</b>: за една година с около ${num(lean)} пункта нагоре. По-скъпите пари обикновено натискат BTC.`}</p>
        <p class="note">Приближение: доходността на държавните облигации показва каква средна лихва очаква пазарът до този срок. Точните шансове за всяко заседание ги дава <a href="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html" target="_blank" rel="noopener">CME FedWatch</a>; за тях няма безплатен източник, който терминалът да чете.</p>`;
      done = true; } catch (e) { el.innerHTML = `<p class="err">Данните за лихвите не се заредиха (${e.message || e}).</p>`; }
  }
  const tick = () => { if (!done && (window.amsShown ? window.amsShown('macro') : true)) load(); };
  addEventListener('ams-view', tick); setInterval(() => { if (window.amsShown && window.amsShown('macro')) { done = false; load(); } }, 3 * 3600e3); setTimeout(tick, 1500);
}
}
