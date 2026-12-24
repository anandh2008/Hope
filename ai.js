// Tavily = result cross-check (web search), Groq = analysis report. Keys: GitHub Secrets
const { evaluate, chance } = require('./brain');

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
  const j = await post('https://api.groq.com/openai/v1/chat/completions', key, {
    model: 'openai/gpt-oss-120b',
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'Reply as JSON with keys "tanglish", "tamil" (Tamil script), "english". Each is the same plain text analysis under 100 words. Compare the past picks with the random expectation honestly. Lottery draws are random: never predict or suggest numbers, never claim improving accuracy.' },
      { role: 'user', content: JSON.stringify(past) },
    ],
  });
  const a = JSON.parse(j.choices[0].message.content);
  return { createdAt: new Date().toISOString(), text: a.tanglish, ta: a.tamil, en: a.english };
}

module.exports = { verify, report };
