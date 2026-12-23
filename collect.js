// GitHub Actions-la daily odum: results collect + next draw numbers save
const fs = require('fs');
const { execFileSync } = require('child_process');
const { parse, htmlToText } = require('./parser');
const { generate } = require('./brain');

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
  const results = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  fs.writeFileSync('data/results.json', JSON.stringify(results));
  fs.writeFileSync('data/seen.json', JSON.stringify([...seen]));

  // Next draw: IST 3 PM-ku munnadi mattum indraikku numbers; illana naalaikku
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  if (ist.getUTCHours() >= 15) ist.setUTCDate(ist.getUTCDate() + 1);
  const target = ist.toISOString().slice(0, 10);
  const picks = load('data/picks.json');
  if (results.length >= 5 && !picks.some(p => p.target === target)) {
    picks.unshift(generate(results, target)); // once saved, never changed
    fs.writeFileSync('data/picks.json', JSON.stringify(picks.slice(0, 400)));
  }
  if (!fs.existsSync('data/picks.json')) fs.writeFileSync('data/picks.json', '[]');
  console.log('total draws:', results.length);
  if (!results.length) process.exit(1); // red mark = source parse aagala
}
main();
