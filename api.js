// Unofficial JSON APIs -> draw object
const { parse } = require('./parser');
const RANK = { first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th' };
const SKIP = /amount|guess|^mc$|location|place|agent|count|winners/i;

const leaves = v => v && typeof v === 'object'
  ? Object.entries(v).filter(([k]) => !SKIP.test(k)).map(([, x]) => leaves(x)).join(' ')
  : String(v ?? '');

function prizeText(obj) {
  let out = '';
  for (const [k, v] of Object.entries(obj || {})) {
    if (SKIP.test(k)) continue;
    const m = k.toLowerCase().match(/cons|[1-9](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth/);
    if (m) out += ` ${m[0] === 'cons' ? 'Consolation' : RANK[m[0]] || m[0]} Prize: ${leaves(v)}`;
    else if (v && typeof v === 'object') out += prizeText(v);
  }
  return out;
}

function isoDate(s) {
  let m = String(s).match(/(20\d\d)-(\d\d)-(\d\d)/);
  if (m) return m[0];
  m = String(s).match(/(\d\d)[-\/.](\d\d)[-\/.](20\d\d)/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

// JSON-la date irukkura ovvoru draw object-ayum kandupidikkum
function fromJson(json) {
  const found = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    const key = Object.keys(o).find(k => /^(draw_?)?date$/i.test(k));
    if (key) {
      const code = Object.values(o).filter(v => typeof v === 'string').join(' ');
      const draw = parse(code + prizeText(o));
      const date = isoDate(o[key]);
      if (draw && date) return found.push({ date, ...draw });
    }
    Object.values(o).forEach(walk);
  })(json);
  return found;
}

module.exports = { fromJson };
