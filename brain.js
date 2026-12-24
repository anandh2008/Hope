// HOPE BRAIN: app-um collector-um use pannra ore logic
function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// position wise digit count (decay < 1 => recent draws-ku weight adhigam)
function table(draws, decay) {
  const t = [0, 1, 2, 3].map(() => Array(10).fill(1));
  draws.forEach((d, i) => {
    const w = Math.pow(decay, draws.length - 1 - i);
    d.endings.forEach(e => [...e].forEach((c, p) => (t[p][+c] += w)));
  });
  return t;
}
function roll(weights, r) {
  let x = r() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) if ((x -= weights[i]) <= 0) return i;
  return weights.length - 1;
}

const STRATEGIES = {
  hot: draws => { const t = table(draws, 1); return r => t.map(p => roll(p.map(v => v ** 8), r)).join(''); },
  trend: draws => { const t = table(draws, 0.9); return r => t.map(p => roll(p.map(v => v ** 8), r)).join(''); },
  cold: draws => { const t = table(draws, 1); return r => t.map(p => roll(p.map(v => (1 / v) ** 8), r)).join(''); },
  random: () => r => String(Math.floor(r() * 10000)).padStart(4, '0'),
};

// sameebathula jeyicha endings-ai thavirkka
const recent = draws => new Set(draws.slice(-7).flatMap(d => d.endings));

function endingsFrom(name, draws, n, r) {
  const banned = recent(draws);
  const next = STRATEGIES[name](draws);
  const out = new Set();
  for (let i = 0; out.size < n && i < n * 50; i++) {
    const e = next(r);
    if (!banned.has(e)) out.add(e);
  }
  for (let i = 0; out.size < n && i < 100000; i++) {
    const e = STRATEGIES.random()(r);
    if (!banned.has(e)) out.add(e);
  }
  return [...out];
}

// Self-check: pazhaya draws-la ovvoru strategy-um evlo hit aachu
function backtest(draws, last = 30) {
  const score = Object.fromEntries(Object.keys(STRATEGIES).map(k => [k, 0]));
  let tested = 0;
  for (let i = Math.max(5, draws.length - last); i < draws.length; i++) {
    const win = new Set(draws[i].endings);
    const past = draws.slice(0, i);
    for (const k in score)
      score[k] += endingsFrom(k, past, 20, rng(draws[i].date + k)).filter(e => win.has(e)).length;
    tested++;
  }
  return { tested, score };
}

// Mistake fix: nalla score pannuna strategy-ku adhiga numbers
function allocate(score, total = 10) {
  const keys = Object.keys(score);
  const slots = Object.fromEntries(keys.map(k => [k, 1]));
  const sum = keys.reduce((a, k) => a + score[k] + 1, 0);
  for (let left = total - keys.length; left > 0; left--) {
    const k = keys.reduce((best, x) =>
      (score[x] + 1) / sum - slots[x] / total > (score[best] + 1) / sum - slots[best] / total ? x : best);
    slots[k]++;
  }
  return slots;
}

// Nijamaana results-oda pazhaya picks-ai compare panni mistake paakkum
function review(draws, prev) {
  const byDate = Object.fromEntries(draws.map(d => [d.date, d]));
  const done = prev.filter(p => byDate[p.target]).sort((a, b) => b.target.localeCompare(a.target)).slice(0, 30);
  const hits = Object.fromEntries(Object.keys(STRATEGIES).map(k => [k, 0]));
  let last = null;
  done.forEach((p, i) => {
    const res = p.picks.map(x => ({ how: x.how, status: evaluate(x.ticket, byDate[p.target]).status }));
    res.forEach(x => { if (x.status === 'WIN') hits[x.how]++; });
    if (i === 0) last = { date: p.target, wins: res.filter(x => x.status === 'WIN').length, close: res.filter(x => x.status === 'CLOSE').length, picks: p.picks };
  });
  return { hits, last };
}

function generate(draws, targetDate, prev = []) {
  const sorted = [...draws].sort((a, b) => a.date.localeCompare(b.date));
  const r = rng('hope' + targetDate);
  const bt = backtest(sorted);
  const { hits, last } = review(sorted, prev);
  // self-test + nijamaana hits (nijam-ku 5x weight)
  const slots = allocate(Object.fromEntries(Object.entries(bt.score).map(([k, v]) => [k, v + 5 * hits[k]])));
  const fix = last && {
    date: last.date, wins: last.wins, close: last.close,
    changes: Object.keys(slots).map(k => [k, last.picks.filter(p => p.how === k).length, slots[k]])
      .filter(([, a, b]) => a !== b).map(([k, a, b]) => `${k}: ${a} → ${b}`),
  };
  const day = new Date(targetDate + 'T00:00:00Z').getUTCDay();
  const sameDay = sorted.filter(d => new Date(d.date + 'T00:00:00Z').getUTCDay() === day);
  const series = (sameDay.pop() || sorted[sorted.length - 1] || {}).first || 'AA';
  const letters = 'ABCDEFGHJKLM';
  const used = new Set();
  const picks = [];
  const won = new Set(sorted.flatMap(d => [d.first, d.second, d.third]).filter(Boolean).map(t => t.slice(-6)));
  for (const k in slots) {
    for (const e of endingsFrom(k, sorted, 40, r)) {
      if (picks.filter(p => p.how === k).length >= slots[k]) break;
      if (used.has(e)) continue;
      const front = String(10 + Math.floor(r() * 90));
      if (won.has(front + e)) continue;
      used.add(e);
      picks.push({ ticket: series[0] + letters[Math.floor(r() * letters.length)] + front + e, how: k });
    }
  }
  return { v: 3, fix, target: targetDate, createdAt: new Date().toISOString(), basedOn: sorted.length, picks, backtest: bt };
}

// Oru ticket-ai oru draw result kooda compare
function evaluate(ticket, draw) {
  const num = ticket.slice(-6);
  const end = num.slice(-4);
  const tops = [['1st Prize', draw.first], ['2nd Prize', draw.second], ['3rd Prize', draw.third]].filter(x => x[1]);
  for (const [prize, t] of tops) if (t === ticket) return { status: 'WIN', prize };
  if (draw.first && draw.first.slice(-6) === num) return { status: 'WIN', prize: 'Consolation' };
  if (draw.tiers) for (const tier in draw.tiers) if (draw.tiers[tier].includes(end)) return { status: 'WIN', prize: tier + ' Prize (' + end + ')' };
  if (draw.endings.includes(end)) return { status: 'WIN', prize: 'Ending ' + end };
  for (const [prize, t] of tops) {
    const diff = [...num].filter((c, i) => c !== t.slice(-6)[i]).length;
    if (diff <= 1) return { status: 'CLOSE', prize: prize + ' ' + t + ' - 1 digit miss' };
  }
  const near = draw.endings.find(e => [...e].filter((c, i) => c !== end[i]).length === 1);
  if (near) return { status: 'CLOSE', prize: near + ' - 1 digit miss' };
  return { status: 'MISS', prize: '' };
}

// Summa random number eduthaalum evlo jeyikkum
function chance(draw) {
  return new Set(draw.endings).size / 10000;
}

module.exports = { generate, evaluate, chance, backtest };
