// AMS BOT 2 - Anastas's AMS strategy + tested boosts. Reads BINANCE BTCUSDT.P candles and tells you what to do.
// Run: node AMS_BOT2.js          (checks once and prints the plan)
//      node AMS_BOT2.js --watch  (checks again after every 4h candle closes)
// Your rules: WINDOW 77/25 + your arrows, both lines in the zone, min 2 arrows, SNS, Mon 11:00 - Fri 23:00,
// 4h pause after a close, lot steps up only after a full stop.
// Boosts (tested 2020-2026): stop = the farther of 1.75 x ATR or the zone extreme + 0.75 ATR (tested 2016-2026), no entry in a volatility storm (top 20% of 90 days),
// max 2 stops per week. Loss at a stop stays your 2800 / 5600 / 9200 $, fees included.
'use strict';
const CFG = { atrMult: 1.75, structBuf: 0.75, volCap: 0.8, maxSlWeek: 2, risk: [2800, 5600, 9200], fee: 0.0004, monHour: 8, friHour: 20,
  safe: false, varchev: false, pauseAfter: 2, pauseDays: 7, target: 20000, maxLoss: 20000 };   // safe: step up only while the attempt is not in minus; pause after 2 stops in a row
const OB = 77, OS = 25, ROB = 80, ROS = 20, H4 = 4 * 3600e3;

function ema(a, n) { const k = 2 / (n + 1); let p = null; return a.map(v => (v == null || isNaN(v)) ? (p = p, null) : (p = p == null ? v : v * k + p * (1 - k))); }
function rma(a, n) { const k = 1 / n; let p = null; return a.map(v => (v == null || isNaN(v)) ? p : (p = p == null ? v : v * k + p * (1 - k))); }

function indicators(B) {   // B: [{t,o,h,l,c}] t = open time ms, 4h
  const n = B.length, c = B.map(b => b.c), st = new Array(n).fill(null);
  for (let i = 13; i < n; i++) { let lo = Infinity, hi = -Infinity; for (let j = i - 13; j <= i; j++) { lo = Math.min(lo, B[j].l); hi = Math.max(hi, B[j].h); } st[i] = 100 * (c[i] - lo) / (hi - lo); }
  const k = ema(st, 3), d = ema(k, 3);
  const up = rma(c.map((v, i) => i ? Math.max(v - c[i - 1], 0) : NaN), 14), dn = rma(c.map((v, i) => i ? Math.max(c[i - 1] - v, 0) : NaN), 14);
  const tr = B.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - c[i - 1]), Math.abs(b.l - c[i - 1])) : b.h - b.l);
  const atr = rma(tr, 14);
  // Varchev confirmation inputs: CCI(20), reversal candles, a swept stop cluster ("сноп") beyond the last 3-bar pivot within 60 bars
  const tp = B.map(b => (b.h + b.l + b.c) / 3), cci = new Array(n).fill(NaN);
  for (let i = 19; i < n; i++) { let m = 0; for (let j = i - 19; j <= i; j++) m += tp[j]; m /= 20; let md = 0; for (let j = i - 19; j <= i; j++) md += Math.abs(tp[j] - m); md /= 20; cci[i] = (tp[i] - m) / (0.015 * md); }
  const pivH = [], pivL = [];
  for (let i = 3; i < n - 3; i++) { let H = true, L = true; for (let j = i - 3; j <= i + 3; j++) { if (B[j].h > B[i].h) H = false; if (B[j].l < B[i].l) L = false; } if (H) pivH.push(i); if (L) pivL.push(i); }
  const swH = new Array(n).fill(false), swL = new Array(n).fill(false);
  const last = (a, lim) => { let lo = 0, hi = a.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] <= lim) { k = m; lo = m + 1; } else hi = m - 1; } return k; };
  for (let i = 10; i < n; i++) {
    let k = last(pivH, i - 4); if (k >= 0 && i - pivH[k] <= 60) { const j = pivH[k], p = B[j].h; let ok = B[i].h > p && B[i].c < p; for (let q = j + 1; ok && q < i; q++) if (B[q].h > p) ok = false; swH[i] = ok; }
    k = last(pivL, i - 4); if (k >= 0 && i - pivL[k] <= 60) { const j = pivL[k], p = B[j].l; let ok = B[i].l < p && B[i].c > p; for (let q = j + 1; ok && q < i; q++) if (B[q].l < p) ok = false; swL[i] = ok; }
  }
  const revDn = B.map((b, i) => { const body = Math.abs(b.c - b.o), uw = b.h - Math.max(b.o, b.c), dw = Math.min(b.o, b.c) - b.l, p = B[i - 1];
    return (uw >= 2 * body && dw <= body) || (!!p && b.c < b.o && p.c > p.o && b.o >= p.c && b.c <= p.o); });
  const revUp = B.map((b, i) => { const body = Math.abs(b.c - b.o), uw = b.h - Math.max(b.o, b.c), dw = Math.min(b.o, b.c) - b.l, p = B[i - 1];
    return (dw >= 2 * body && uw <= body) || (!!p && b.c > b.o && p.c < p.o && b.o <= p.c && b.c >= p.o); });
  return B.map((b, i) => {
    const rsi = up[i] == null ? null : 100 - 100 / (1 + up[i] / dn[i]);
    let pct = null;                                          // rank of today's ATR among the last 540 bars (90 days)
    if (i >= 119) { const s = Math.max(0, i - 539); let below = 0, eq = 0; for (let j = s; j <= i; j++) { if (atr[j] < atr[i]) below++; else if (atr[j] === atr[i]) eq++; } pct = (below + (eq + 1) / 2) / (i - s + 1); }
    return { ...b, k: k[i], d: d[i], rsi, atr: atr[i], pct, cci: cci[i], swH: swH[i], swL: swL[i], revDn: revDn[i], revUp: revUp[i], top: k[i] > OB || rsi > ROB, bot: k[i] < OS || rsi < ROS };
  });
}

function snsFromHourly(H) {   // H: 1h candles [{t,o,c}] -> {mondayISO: Set}
  const by = new Map(H.map(x => [x.t, x])), out = {};
  for (const x of H) {
    const dt = new Date(x.t); if (dt.getUTCDay() !== 1 || dt.getUTCHours() !== 1) continue;   // Monday 01:00 UTC candle
    const c2 = by.get(x.t - 2 * 3600e3), c1 = by.get(x.t - 3 * 3600e3); if (!c1 || !c2) continue;
    const g = [c1, c2, x].map(z => z.c >= z.o);
    const set = g[2] === g[1] ? new Set(['long', 'short']) : new Set([g[2] ? 'short' : 'long']); set.dir = g[1] ? 'up' : 'down';   // 2nd candle green = market up this week
    out[new Date(x.t - 3600e3).toISOString().slice(0, 10)] = set;
  }
  return out;
}

function winText(t = Date.now()) {   // the trading window in Bulgarian time: Mon 11:00 - Fri 23:00 in summer, Mon 10:00 - Fri 22:00 in winter
  const d = new Date(t), h = H => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), H)).toLocaleString('en-GB', { timeZone: 'Europe/Sofia', hour: '2-digit', hour12: false });
  return `пон. ${h(CFG.monHour)}:00 до пет. ${h(CFG.friHour)}:00`;
}
function varchevConf(X, i, sig, swept) {   // Varchev: CCI back through ±100, or a reversal candle, in the last 3 candles, or a swept stop cluster
  const conf = { cci: false, candle: false, snop: !!swept };
  for (let j = Math.max(1, i - 2); j <= i; j++) {
    const p = X[j - 1].cci, q = X[j].cci;
    if (sig === 'short' ? p > 100 && q <= 100 : p < -100 && q >= -100) conf.cci = true;
    if (sig === 'short' ? X[j].revDn : X[j].revUp) conf.candle = true;
  }
  X[i].conf = conf;
  return conf.cci || conf.candle || conf.snop;
}
function run(B, allow, start = 0) {   // walks the closed candles exactly like the tested engine
  const X = indicators(B), trades = []; let pos = null, lastExit = null, step = 0, ep = { top: null, bot: null }, bal = 0, streak = 0, pauseUntil = 0; const slw = {};
  for (let xi = 0; xi < X.length; xi++) {
    const r = X[xi], ct = r.t + H4, cd = new Date(ct), dow = (cd.getUTCDay() + 6) % 7, hr = cd.getUTCHours();
    const wk = new Date(ct - dow * 864e5).toISOString().slice(0, 10);
    if (pos) {
      const hit = pos.side === 'short' ? r.h >= pos.sl : r.l <= pos.sl;
      const ex = pos.side === 'short' ? (r.k < OS && r.d < OS) : (r.k > OB && r.d > OB);
      const fri = dow === 4 && hr >= CFG.friHour;
      let px = null, why = null;
      if (hit) { px = pos.sl; why = 'SL'; } else if (ex) { px = r.c; why = 'exit'; } else if (fri) { px = r.c; why = 'friday'; }
      if (px != null) {
        const pts = pos.side === 'short' ? pos.entry - px : px - pos.entry, pnl = pos.units * pts - pos.units * (pos.entry + px) * CFG.fee;
        trades.push({ ...pos, exitT: ct, exit: px, why, pnl });
        if (why === 'SL') slw[wk] = (slw[wk] || 0) + 1;
        bal += pnl;
        if (pnl > 0) { step = 0; streak = 0; }
        else if (why === 'SL') { streak++; step = CFG.safe && bal < 0 ? 0 : (step + 1) % 3; if (CFG.safe && streak >= CFG.pauseAfter) { pauseUntil = ct + CFG.pauseDays * 864e5; streak = 0; } }
        if (bal >= CFG.target || bal <= -CFG.maxLoss) { bal = 0; step = 0; streak = 0; }
        pos = null; lastExit = ct;
      }
    }
    let sig = null;
    for (const [z, inside, arr] of [['top', r.k > OB || r.d > OB, r.top], ['bot', r.k < OS || r.d < OS, r.bot]]) {
      if (inside) { const e = ep[z] || { n: 0, k: false, d: false, x: z === 'top' ? r.h : r.l, sw: false }; e.x = z === 'top' ? Math.max(e.x, r.h) : Math.min(e.x, r.l); e.n += arr ? 1 : 0; e.sw = e.sw || (z === 'top' ? r.swH : r.swL); e.k = e.k || (z === 'top' ? r.k > OB : r.k < OS); e.d = e.d || (z === 'top' ? r.d > OB : r.d < OS); ep[z] = e; }
      else if (ep[z]) { if (!arr && ep[z].n >= 2 && ep[z].k && ep[z].d) { sig = z === 'top' ? 'short' : 'long'; r.ext = z === 'top' ? Math.max(ep[z].x, r.h) : Math.min(ep[z].x, r.l); r.swept = !!ep[z].sw || (z === 'top' ? r.swH : r.swL); } ep[z] = null; }
    }
    const why = !sig ? null : pos ? 'вече сме в сделка' : r.t < start ? 'преди началото'
      : !((dow < 4 || (dow === 4 && hr < CFG.friHour)) && !(dow === 0 && hr < CFG.monHour)) ? `извън прозореца ${winText(ct)}`
      : !(allow[wk] && allow[wk].has(sig)) ? 'SNS тази седмица забранява ' + (sig === 'long' ? 'лонг' : 'шорт')
      : lastExit != null && ct - lastExit <= H4 ? 'по-малко от 4 часа след затваряне'
      : r.pct > CFG.volCap ? 'буря във волатилността (горните 20%)'
      : (slw[wk] || 0) >= CFG.maxSlWeek ? 'вече 2 стопа тази седмица'
      : CFG.varchev && !varchevConf(X, xi, sig, r.swept) ? 'няма потвърждение по Варчев (CCI, свещ или сноп)'
      : CFG.safe && ct < pauseUntil ? 'защитна пауза след 2 стопа поред' : '';
    if (sig) r.signal = { sig, skipped: why };
    if (!sig || why) continue;
    // stop = the farther of: 1.75 ATR, or past the zone's extreme (top/bottom of the move) + 0.75 ATR; kept within 0.5-4 ATR
    const sd = Math.min(Math.max((sig === 'short' ? r.ext - r.c : r.c - r.ext) + CFG.structBuf * r.atr, 0.5 * r.atr), 4 * r.atr);
    const dist = Math.max(CFG.atrMult * r.atr, sd), sl = sig === 'short' ? r.c + dist : r.c - dist, units = CFG.risk[step] / (dist + (r.c + sl) * CFG.fee);   // the lot counts the fees for opening and closing too, so a full stop loses exactly 2800 / 5600 / 9200 $ and step 3 never breaks the 10 000 $ daily limit
    pos = { side: sig, entryT: ct, entry: r.c, dist, units, step, sl };
  }
  return { trades, pos, step, bal, pauseUntil, last: X[X.length - 1], bars: X };
}

async function klines(interval, n) {   // newest n closed candles from Binance USDT-M futures
  let out = [], end = Date.now();
  while (out.length < n) {
    const u = `https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=${interval}&limit=1500&endTime=${end}`;
    const a = await (await fetch(u)).json(); if (!a.length) break;
    out = a.map(x => ({ t: x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], closeT: x[6] })).concat(out); end = a[0][0] - 1;
  }
  const now = Date.now(); return out.filter(x => x.closeT < now).slice(-n);
}

const bg = t => new Date(t).toLocaleString('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const side = s => s === 'short' ? 'ШОРТ' : 'ЛОНГ';

async function check() {
  const B = await klines('4h', 3000), H = await klines('1h', 1500);
  const allow = snsFromHourly(H), res = run(B, allow, B[B.length - 1].t - 120 * 864e5);
  const L = res.last, lines = [];
  lines.push(`AMS BOT 2 | последна затворена 4h свещ: ${bg(L.t + H4)} | цена ${L.c} | червена ${L.k.toFixed(1)} синя ${L.d.toFixed(1)}`);
  if (res.pos) {
    const p = res.pos;
    lines.push(`ОТВОРЕНА ПОЗИЦИЯ: ${side(p.side)} от ${bg(p.entryT)} на ${p.entry} | стоп ${p.sl.toFixed(1)} (${p.dist.toFixed(0)} пункта) | лот ${p.units.toFixed(2)} BTC | риск ${CFG.risk[p.step]} $`);
    lines.push('Излизаме, когато двете линии влязат в отсрещната зона, или в петък в 23:00 (зимно 22:00).');
  } else {
    lines.push(`Няма отворена позиция. Следващата сделка е на стъпка ${res.step + 1}: риск ${CFG.risk[res.step]} $.`);
  }
  if (L.signal) lines.push(L.signal.skipped ? `Сигнал за ${side(L.signal.sig)} на тази свещ, но НЕ влизаме: ${L.signal.skipped}.` : `>>> ВЛИЗАЙ ${side(L.signal.sig)} СЕГА <<<`);
  const t = res.trades.slice(-3).map(x => `${side(x.side)} ${bg(x.entryT)} -> ${bg(x.exitT)} ${x.why} ${x.pnl >= 0 ? '+' : ''}${x.pnl.toFixed(0)} $`);
  if (t.length) lines.push('Последни сделки на бота: ' + t.join(' | '));
  console.log(lines.join('\n'));
  return res;
}

if (typeof module !== 'undefined') module.exports = { indicators, snsFromHourly, run, CFG, klines, check };
if (typeof require !== 'undefined' && require.main === module) {
  const loop = async () => { try { await check(); } catch (e) { console.log('Грешка при връзка с Binance:', e.message); } };
  loop();
  if (process.argv.includes('--watch')) {   // wake 30 s after each 4h close
    const next = () => { const n = Date.now(), w = H4 - (n % H4) + 30e3; setTimeout(async () => { console.log('\n' + '-'.repeat(60)); await loop(); next(); }, w); };
    next();
  }
}
