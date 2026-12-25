// GitHub Actions-la daily odum: results collect + next draw numbers save
const fs = require('fs');
const { execFileSync } = require('child_process');
const { parse, htmlToText } = require('./parser');
const { generate } = require('./brain');
const { fromJson } = require('./api');
const ai = require('./ai');

const KLR = 'https://indialotteryapi.com/wp-json/klr/v1';
const APIS = [KLR + '/latest', 'https://raw.githubusercontent.com/Babuperumana/kerala-lottery-api/main/result.json'];
const HISTORY_DAYS = 400, HISTORY_PER_RUN = 60;

const SOURCES = [
  { name: 'official', index: 'https://statelottery.kerala.gov.in/index.php/lottery-result-view', link: /\.pdf|result/i },
  { name: 'kllotteryresult', index: 'https://www.kllotteryresult.com/kerala-lottery-results', link: /-today-result-/ },
  { name: 'kllotteryresult-today', index: 'https://www.kllotteryresult.com/kerala-lottery-result-today', link: /-today-result-/ },
  { name: 'keralalotterytoday', index: 'https://www.keralalotterytoday.com/', link: /result/i },
];
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const MAX_PAGES = 150; // oru run-ku; meedhi adutha run-la

const load = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return []; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function dateOf(url, text) {
  let m = url.toLowerCase().match(new RegExp(`(${MONTHS.join('|')})-(\\d{1,2})-(20\\d\\d)`));
  if (m) return `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = (url + ' ' + text.slice(0, 1500)).match(/\b(\d{2})[-\/.](\d{2})[-\/.](20\d\d)\b/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (HopeApp personal use)' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}

async function textOf(buf) {
  if (buf.slice(0, 4).toString() !== '%PDF') return htmlToText(buf.toString('utf8'));
  fs.writeFileSync('/tmp/r.pdf', buf);
  return execFileSync('pdftotext', ['-layout', '/tmp/r.pdf', '-']).toString().replace(/\s+/g, ' ');
}

async function main() {
  fs.mkdirSync('data', { recursive: true });
  const byDate = new Map(load('data/results.json').map(d => [d.date, d]));
  const seen = new Set(load('data/seen.json'));
  let pages = 0;
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const host = u => new URL(u).hostname;
  // APIs first; history-ku date vaariya kekkurom (oru run-ku konjam konjam)
  const missing = [];
  for (let i = 1; i <= HISTORY_DAYS && missing.length < HISTORY_PER_RUN; i++) {
    const d = new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10);
    if (!byDate.has(d)) missing.push(d);
  }
  for (const url of [...APIS, ...missing.map(d => `${KLR}/by-date?date=${d}`)]) {
    const asked = url.split('?date=')[1];
    try {
      const draws = fromJson(JSON.parse((await get(url)).toString('utf8')));
      console.log('api', url, 'draws:', draws.length);
      for (const d of draws) {
        if (d.date > today || (asked && d.date !== asked)) continue;
        if ([...byDate.values()].some(x => x.date !== d.date && x.first === d.first)) continue;
        const next = { ...d, source: host(url), host: host(url), verified: false };
        const old = byDate.get(d.date);
        if (!old) byDate.set(d.date, next);
        else if (old.host !== next.host && old.first === next.first) old.verified = true;
        else if (old.host === next.host && next.endings.length > old.endings.length) byDate.set(d.date, { ...next, verified: old.verified });
      }
    } catch (e) { console.log('api fail', url, e.message); }
    await sleep(500);
  }
  for (const s of SOURCES) {
    try {
      // index page-la irundhu links mattum edukkurom (pala draw mix aagum, parse panna koodadhu)
      const html = (await get(s.index)).toString('utf8');
      const links = [...new Set([...html.matchAll(/href=["']([^"'#]+)["']/g)]
        .filter(m => s.link.test(m[1])).map(m => new URL(m[1].replace(/&amp;/g, '&'), s.index).href))];
      console.log(s.name, 'links:', links.length);
      for (const url of links) {
        if (pages >= MAX_PAGES) break;
        if (seen.has(url) || url === s.index) continue;
        pages++;
        try {
          const text = await textOf(await get(url));
          const draw = parse(text);
          const date = dateOf(url, text);
          if (!draw || !date || date > today) continue;
          // pazhaya result-ai pudhu date-la kaattura page-ai thavirkka
          if ([...byDate.values()].some(d => d.date !== date && d.first === draw.first)) continue;
          if (date < today) seen.add(url); // indraikku page update aagum, marubadi padikkanum
          const next = { date, ...draw, source: s.name, host: host(url), verified: s.name === 'official' };
          const old = byDate.get(date);
          if (!old) byDate.set(date, next);
          else if (s.name === 'official') byDate.set(date, next);
          else if (old.host === next.host) {
            if (next.endings.length > old.endings.length) byDate.set(date, { ...next, verified: old.verified });
          } else if (old.first === next.first) old.verified = true;
          await sleep(500);
        } catch (e) { console.log('skip', url, e.message); }
      }
    } catch (e) { console.log(s.name, 'failed:', e.message); }
  }
  try { await ai.official(byDate, today, process.env.TAVILY_API_KEY); } catch (e) { console.log('tavily official fail', e.message); }
  const results = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  try { await ai.verify(results[0], process.env.TAVILY_API_KEY); } catch (e) { console.log('tavily fail', e.message); }
  fs.writeFileSync('data/results.json', JSON.stringify(results));
  fs.writeFileSync('data/seen.json', JSON.stringify([...seen]));

  // Next draw: IST 3 PM-ku munnadi mattum indraikku numbers; illana naalaikku
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  if (ist.getUTCHours() >= 15) ist.setUTCDate(ist.getUTCDate() + 1);
  const target = ist.toISOString().slice(0, 10);
  const picks = load('data/picks.json');
  const i = picks.findIndex(p => p.target === target);
  // naalaikku numbers: indraikku full result vandha apram (illana 8 PM-ku apram)
  const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  const ready = hour < 15 || hour >= 20 || (byDate.get(today)?.endings.length || 0) >= 250;
  if (ready && results.length >= 5 && (i < 0 || picks[i].v !== 3)) { // draw-ku munnadi mattum
    if (i >= 0) picks.splice(i, 1);
    picks.unshift(generate(results, target, picks));
    fs.writeFileSync('data/picks.json', JSON.stringify(picks.slice(0, 400)));
  }
  if (!fs.existsSync('data/picks.json')) fs.writeFileSync('data/picks.json', '[]');
  try {
    const rep = await ai.report(results, picks, process.env.GROQ_API_KEY);
    if (rep) fs.writeFileSync('data/report.json', JSON.stringify(rep));
  } catch (e) { console.log('groq fail', e.message); }
  console.log('total draws:', results.length);
  if (!results.length) process.exit(1); // red mark = source parse aagala
}
main();
