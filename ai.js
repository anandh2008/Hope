// Tavily = result cross-check (web search), Groq = analysis report. Keys: GitHub Secrets
const fs = require('fs');
const { evaluate, chance } = require('./brain');
const { parse } = require('./parser');

const OFFICIAL = 'statelottery.kerala.gov.in';
const LIST = `https://${OFFICIAL}/index.php/lottery-result-view`;

// Tavily vazhiya official website-la irundhu indraikku result
async function official(byDate, today, key) {
  const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  const date = hour >= 15 ? today : new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  const old = byDate.get(date);
  if (!key || old?.official) return;
  // free credits mudiyaama irukka oru naalaikku 6 thadava mattum
  let used = { day: '', count: 0 };
  try { used = JSON.parse(fs.readFileSync('data/tavily.json', 'utf8')); } catch {}
  if (used.day !== today) used = { day: today, count: 0 };
  if (used.count >= 6) return;
  used.count++;
  fs.writeFileSync('data/tavily.json', JSON.stringify(used));

  const [y, m, d] = date.split('-');
  const dated = new RegExp(`${d}[-/.]${m}[-/.]${y}`);
  const found = await post('https://api.tavily.com/search', key, {
    query: `Kerala state lottery result ${d}/${m}/${y} ${old?.code || ''}`,
    include_domains: [OFFICIAL], include_raw_content: true, max_results: 8 });
  const urls = [LIST, ...(found.results || []).map(r => r.url)].slice(0, 5);
  const page = await post('https://api.tavily.com/extract', key, { urls, extract_depth: 'advanced' });

  for (const r of [...(found.results || []), ...(page.results || [])]) {
    if (new URL(r.url).hostname !== OFFICIAL) continue;
    const text = (r.raw_content || r.content || '').replace(/\s+/g, ' ');
    const draw = dated.test(text) && parse(text);
    // vera date / vera draw page-ai thavirkka
    if (!draw || (old?.code && draw.code !== old.code)) continue;
    if (old && old.first === draw.first) Object.assign(old, { verified: true, official: true });
    else if (draw.endings.length >= 200) byDate.set(date, { date, ...draw, source: 'official', host: OFFICIAL, verified: true, official: true });
    else continue;
    console.log('official result kedaichadhu:', date, draw.first);
    return;
  }
  console.log('official result innum kedaikkala:', date, 'urls:', urls.length, 'extracted:', (page.results || []).length);
}


async function post(url, key, body) {
  const res = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// latest result-oda 1st prize vera website-layum irukka
async function verify(draw, key) {
  if (!key || !draw || draw.verified) return;
  const j = await post('https://api.tavily.com/search', key,
    { query: `Kerala lottery result ${draw.date} ${draw.code} first prize`, max_results: 8, include_raw_content: true });
  const num = draw.first.slice(2);
  const re = new RegExp(draw.first.slice(0, 2) + '\\s?' + num);
  const hit = (j.results || []).find(r => !r.url.includes(draw.host) && re.test(`${r.content} ${r.raw_content}`));
  if (hit) { draw.verified = true; draw.verifiedBy = new URL(hit.url).hostname; }
}

async function report(results, picks, key) {
  if (!key) return null;
  const byDate = Object.fromEntries(results.map(r => [r.date, r]));
  const past = picks.filter(p => byDate[p.target]).slice(0, 30).map(p => {
    const list = p.picks.map(x => evaluate(x.ticket, byDate[p.target]).status);
    return { date: p.target, win: list.filter(s => s === 'WIN').length, close: list.filter(s => s === 'CLOSE').length,
      randomExpected: +(chance(byDate[p.target]) * list.length).toFixed(2) };
  });
  if (!past.length) return null;
  try { // pudhu result illana Groq-ai marubadi kekka vendaam
    if (JSON.parse(require('fs').readFileSync('data/report.json', 'utf8')).for === past[0].date) return null;
  } catch {}
  const j = await post('https://api.groq.com/openai/v1/chat/completions', key, {
    model: 'openai/gpt-oss-120b',
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'Reply as JSON with keys "tanglish", "tamil" (Tamil script), "english". Each is the same plain text analysis under 100 words. Compare the past picks with the random expectation honestly. Lottery draws are random: never predict or suggest numbers, never claim improving accuracy.' },
      { role: 'user', content: JSON.stringify(past) },
    ],
  });
  const a = JSON.parse(j.choices[0].message.content);
  return { for: past[0].date, createdAt: new Date().toISOString(), text: a.tanglish, ta: a.tamil, en: a.english };
}

module.exports = { verify, report, official };
