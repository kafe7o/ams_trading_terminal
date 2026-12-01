// Робот за сайта: сваля макро данните (FRED и COT за CME биткойн) в папка data/, за да ги чете страницата.
// Пуска се от GitHub Actions на всеки 6 часа; на компютъра ги дава server.js.
import { mkdir, writeFile } from 'node:fs/promises';

const IDS = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'DTWEXBGS', 'DGS10', 'T10Y2Y', 'DFF', 'T5YIE', 'DCOILWTICO'];
const COT = "https://publicreporting.cftc.gov/resource/gpe5-46if.json?$limit=60&$order=report_date_as_yyyy_mm_dd%20DESC&$where=market_and_exchange_names=%27BITCOIN%20-%20CHICAGO%20MERCANTILE%20EXCHANGE%27";
const get = async url => { const r = await fetch(url, { headers: { 'user-agent': 'AMS-terminal/1.0' } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); };

await mkdir('data', { recursive: true });
let bad = 0;
for (const id of IDS) {
  try { await writeFile(`data/fred_${id}.csv`, await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`)); console.log('ok', id); }
  catch (e) { bad++; console.log('грешка', id, e.message); }
}
try { const t = await get(COT); JSON.parse(t); await writeFile('data/cot.json', t); console.log('ok COT'); }
catch (e) { bad++; console.log('грешка COT', e.message); }
try {   // the week's economic calendar for the news section (USD, high and medium impact)
  const j = JSON.parse(await get('https://nfs.faireconomy.media/ff_calendar_thisweek.json'));
  await writeFile('data/cal.json', JSON.stringify(j.filter(e => e.country === 'USD' && (e.impact === 'High' || e.impact === 'Medium')).map(e => ({ t: Date.parse(e.date), title: e.title, impact: e.impact, forecast: e.forecast || '', previous: e.previous || '' }))));
  console.log('ok календар');
} catch (e) { console.log('грешка календар', e.message); }
if (bad === IDS.length + 1) process.exit(1);   // nothing came: fail so it shows up in Actions
