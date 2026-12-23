// Result page / PDF text -> draw object
const TICKET = /\b([A-Z]{2})\s?(\d{6})\b/;
const HEAD = /(cons(?:olation)?\.?\s*prize|\b[1-9](?:st|nd|rd|th)\s*prize)/gi;

function htmlToText(html) {
  return html.replace(/<(script|style|nav|footer)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
}

function parse(text) {
  const clean = text
    .replace(/(?:Rs\.?\s*:?|₹|INR)\s*[\d,]+\s*(?:\/-)?/gi, ' ')
    .replace(/\b\d{1,2}[-\/.]\d{1,2}[-\/.]20\d\d\b/g, ' ')
    .replace(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d\d\b/gi, ' ');
  const heads = [...clean.matchAll(HEAD)];
  const draw = { first: '', second: '', third: '', tiers: {} };
  heads.forEach((h, i) => {
    let seg = clean.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : h.index + 3000);
    seg = seg.split(/download|disclaimer|prize winners are|previous|related|faq|prize structure|next draw/i)[0];
    const name = h[0].toLowerCase();
    if (name.startsWith('cons')) return;
    const rank = +name[0];
    if (rank <= 3) {
      const m = seg.match(TICKET);
      const key = ['first', 'second', 'third'][rank - 1];
      if (m && !draw[key]) draw[key] = m[1] + m[2];
    } else {
      const nums = [...new Set(seg.match(/\b\d{4}\b/g) || [])];
      const tier = h[0].match(/\d\w\w/)[0];
      if (nums.length > (draw.tiers[tier] || []).length) draw.tiers[tier] = nums;
    }
  });
  draw.endings = [...new Set(Object.values(draw.tiers).flat())];
  const code = text.match(/\b(BT|SS|DL|KN|SK|KR|SM|BR)[- ]?(\d{1,3})\b/);
  draw.code = code ? code[1] + '-' + code[2] : '';
  return draw.first && draw.endings.length >= 10 ? draw : null;
}

module.exports = { parse, htmlToText };
