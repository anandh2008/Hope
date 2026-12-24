// Maths tricks exam: pazhaya draws mattum paathu adutha draw-ku 10 numbers, apram compare
const fs = require('fs');
const pad = n => String(((Math.round(n) % 10000) + 10000) % 10000).padStart(4, '0');
const last = d => +d.first.slice(-4);
const map = (s, f) => [...s].map((c, i) => f(+c, i) % 10).join('');
const ten = f => Array.from({ length: 10 }, (_, k) => f(k));
const count = past => {
  const c = {};
  past.forEach(d => d.endings.forEach(e => (c[e] = (c[e] || 0) + 1)));
  return c;
};
const byCount = (past, dir) => {
  const c = count(past);
  return Array.from({ length: 10000 }, (_, i) => pad(i)).sort((a, b) => dir * ((c[b] || 0) - (c[a] || 0))).slice(0, 10);
};

let seed = 12345;
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

const TRICKS = {
  'mirror': p => ten(k => map(pad(last(p.at(-1)) + k), c => c + 5)),
  'plus-one': p => ten(k => map(pad(last(p.at(-1))), c => c + k + 1)),
  'difference': p => ten(k => pad(Math.abs(last(p.at(-1)) - last(p.at(-2))) + k)),
  'sum': p => ten(k => pad(last(p.at(-1)) + last(p.at(-2)) + k)),
  'fibonacci': p => ten(k => pad(last(p.at(-1)) + [1, 2, 3, 5, 8, 13, 21, 34, 55, 89][k])),
  'average-7': p => ten(k => pad(p.slice(-7).reduce((a, d) => a + last(d), 0) / 7 + k)),
  'weekly': p => ten(k => pad(last(p.at(-7)) + k * 1111)),
  'reverse': p => ten(k => pad(+[...pad(last(p.at(-1)) + k)].reverse().join(''))),
  'hot': p => byCount(p, 1),
  'cold': p => byCount(p, -1),
  'RANDOM': () => ten(() => pad(Math.floor(rand() * 10000))),
};

const oneOff = (a, b) => [...a].filter((c, i) => c !== b[i]).length === 1;

function exam(draws) {
  const d = [...draws].sort((a, b) => a.date.localeCompare(b.date));
  const table = {};
  for (const name in TRICKS) {
    const r = { exact: 0, close: 0, numbers: 0 };
    for (let i = 7; i < d.length; i++) {
      const win = new Set(d[i].endings);
      for (const g of TRICKS[name](d.slice(0, i))) {
        r.numbers++;
        if (win.has(g)) r.exact++;
        else if (d[i].endings.some(e => oneOff(e, g))) r.close++;
      }
    }
    table[name] = { 'exact %': +(100 * r.exact / r.numbers).toFixed(2), 'close %': +(100 * r.close / r.numbers).toFixed(2), tested: r.numbers };
  }
  return table;
}

module.exports = { exam };
if (require.main === module) {
  const draws = JSON.parse(fs.readFileSync('data/results.json', 'utf8'));
  if (draws.length < 30) console.log('Tricks test-ku kammi-nalum 30 draws venum. Ippo:', draws.length);
  else console.table(exam(draws));
}
