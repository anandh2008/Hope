import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Image, ScrollView, Pressable, RefreshControl, StyleSheet, AppState } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Clipboard from 'expo-clipboard';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { evaluate, chance } from './brain';
import { fromJson } from './api';

const LIVE = ['https://indialotteryapi.com/wp-json/klr/v1/latest',
  'https://raw.githubusercontent.com/Babuperumana/kerala-lottery-api/main/result.json'];

async function getJson(url) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 10000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// pudhu date-ai serkkum; same draw-la full list vandhaa update pannum
function merge(results, live) {
  const map = new Map(results.map(d => [d.date, d]));
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  for (const d of live) {
    if (d.date > today || [...map.values()].some(x => x.date !== d.date && x.first === d.first)) continue;
    const old = map.get(d.date);
    if (!old && results[0] && d.date < results[0].date) continue;
    if (!old || (old.first === d.first && d.endings.length > old.endings.length))
      map.set(d.date, { ...d, source: 'live', verified: old?.verified || false });
  }
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// Unga GitHub repo (public-a irukkanum)
const BASE = 'https://raw.githubusercontent.com/anandh2008/hope/main/data/';

const C = { bg: '#0A0A0A', card: '#141414', line: '#2A2517', gold: '#D4AF37', soft: '#F5E3A1', text: '#F5F5F0', dim: '#8E8A7E', win: '#5BD58A', close: '#F2B84B' };
const F = { r: 'Poppins_400Regular', m: 'Poppins_500Medium', s: 'Poppins_600SemiBold', b: 'Poppins_700Bold' };
const TABS = [['Home', '⌂'], ['My Picks', '★'], ['Search', '⌕'], ['Results', '☰']];
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const NAMES = { SM: 'Samrudhi', BT: 'Bhagyathara', SS: 'Sthree Sakthi', DL: 'Dhanalekshmi', KN: 'Karunya Plus', SK: 'Suvarna Keralam', KR: 'Karunya', BR: 'Bumper' };
const WEEK = ['SM', 'BT', 'SS', 'DL', 'KN', 'SK', 'KR']; // Sunday -> Saturday
// code illana date-oda kizhamai vechu peru
const lottery = (date, code) => NAMES[code?.slice(0, 2)] || NAMES[WEEK[new Date(date + 'T00:00:00Z').getUTCDay()]];
const split = t => t ? `${t.slice(0, 2)} ${t.slice(2)}` : '-';

export default function App() {
  const [fontsReady, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold });
  const [tab, setTab] = useState('Home');
  const [data, setData] = useState({ results: [], picks: [] });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [report, setReport] = useState(null);

  const [online, setOnline] = useState(null); // null = check pannitu irukkom

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [results, picks] = await Promise.all(['results', 'picks'].map(n => getJson(`${BASE}${n}.json?t=${Date.now()}`)));
      // GitHub late aanaalum app neradiyaa latest result-ai edukkum
      const live = await Promise.all(LIVE.map(u => getJson(u).then(fromJson).catch(() => [])));
      setData({ results: merge(results, live.flat()), picks });
      setOnline(true);
      setNote('');
      getJson(`${BASE}report.json?t=${Date.now()}`).then(setReport).catch(() => {});
    } catch (e) {
      // HTTP error = server problem, matha ellaam = internet illa
      setNote(e.message.startsWith('HTTP') ? 'Server-la data kedaikkala (' + e.message + ')' : 'Internet connection check pannunga');
      setOnline(false);
    }
    setBusy(false);
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', x => x === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    // offline: 10 sec, draw neram (3-6 PM IST): 1 min, matha neram: 5 min
    let ticks = 0;
    const id = setInterval(() => {
      const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
      ticks++;
      if (online === false || (hour >= 15 && hour < 18 && ticks % 6 === 0) || ticks % 30 === 0) refresh();
    }, 10000);
    return () => clearInterval(id);
  }, [online, refresh]);

  if (!fontsReady && !fontError) return <View style={s.root} />;

  if (!online) return (
    <View style={[s.root, s.lock]}>
      <StatusBar style="light" />
      <Image source={require('./logo.png')} style={{ width: 110, height: 110 }} />
      <Text style={s.brand}>HOPE</Text>
      <Text style={[s.dim, { textAlign: 'center' }]}>{online === null ? 'Connect aagudhu...' : note}</Text>
      {online === false && (
        <Pressable onPress={refresh} style={[s.copyAll, { paddingHorizontal: 36 }]}>
          <Text style={s.copyText}>{busy ? '...' : 'Retry'}</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <StatusBar style="light" />
        <View style={s.header}>
          <Image source={require('./logo.png')} style={s.logo} />
          <View style={{ flex: 1 }}>
            <Text style={s.brand}>HOPE</Text>
            <Text style={s.tag}>Kerala Lottery Insights</Text>
          </View>
          <Pressable onPress={refresh} style={s.pill}><Text style={s.pillText}>{busy ? '...' : '↻ Refresh'}</Text></Pressable>
        </View>
        {!!note && <Text style={s.warn}>{note}</Text>}
        <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 6 }} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} colors={[C.gold]} progressBackgroundColor={C.card} />}>
          {tab === 'Home' && <Home {...data} />}
          {tab === 'My Picks' && <Mine {...data} report={report} />}
          {tab === 'Search' && <Search {...data} />}
          {tab === 'Results' && (data.results.length
            ? data.results.slice(0, 60).map(d => <Result key={d.date} d={d} />)
            : <Empty text="Results innum varala. Refresh pannunga." />)}
        </ScrollView>
        <View style={s.tabs}>
          {TABS.map(([t, icon]) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]}>
              <Text style={[s.tabIcon, tab === t && { color: C.gold }]}>{icon}</Text>
              <Text style={[s.tabText, tab === t && { color: C.gold }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const Card = ({ title, sub, gold, children }) => (
  <View style={[s.card, gold && { borderColor: C.gold }]}>
    {!!title && <Text style={s.title}>{title}</Text>}
    {!!sub && <Text style={s.dim}>{sub}</Text>}
    {children}
  </View>
);
const Empty = ({ text }) => <Card><Text style={[s.dim, { textAlign: 'center', paddingVertical: 24 }]}>{text}</Text></Card>;

function Result({ d }) {
  const [open, setOpen] = useState(false);
  return (
    <Card title={lottery(d.date, d.code)} sub={`${nice(d.date)}  •  ${d.code}  •  ${d.verified ? '✓ Verified' : 'Single source'}`}>
      <Text style={s.label}>1ST PRIZE</Text>
      <Text style={s.big}>{split(d.first)}</Text>
      <View style={s.row}>
        {[['2ND', d.second], ['3RD', d.third]].map(([k, v]) => (
          <View key={k} style={s.box}><Text style={s.label}>{k}</Text><Text style={s.mid}>{split(v)}</Text></View>
        ))}
      </View>
      {open && Object.entries(d.tiers || {}).map(([k, v]) => (
        <View key={k} style={{ marginTop: 12 }}>
          <Text style={s.label}>{k.toUpperCase()} PRIZE</Text>
          <Text style={s.nums}>{v.join('   ')}</Text>
        </View>
      ))}
      <Pressable onPress={() => setOpen(!open)} style={s.more}>
        <Text style={s.pillText}>{open ? 'Hide' : 'Show all prizes'}</Text>
      </Pressable>
    </Card>
  );
}

function Home({ results, picks }) {
  const next = picks[0];
  const [copied, setCopied] = useState('');
  const copy = async (text, key) => {
    await Clipboard.setStringAsync(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };
  const fix = next?.fix;
  return (
    <>
      {next ? (
        <Card gold title={`Hope 10 • ${lottery(next.target)}`} sub={`Next draw • ${nice(next.target)}`}>
          {next.picks.map((p, i) => (
            <Pressable key={p.ticket} style={s.pick} onPress={() => copy(split(p.ticket), p.ticket)}>
              <Text style={s.rank}>{String(i + 1).padStart(2, '0')}</Text>
              <Text style={s.num}>{split(p.ticket)}</Text>
              <Text style={[s.chip, copied === p.ticket && { color: C.win }]}>{copied === p.ticket ? 'Copied ✓' : `${p.how}  ⧉`}</Text>
            </Pressable>
          ))}
          <Pressable style={s.copyAll} onPress={() => copy(next.picks.map(p => split(p.ticket)).join('\n'), 'all')}>
            <Text style={s.copyText}>{copied === 'all' ? 'Copied ✓' : '⧉ Copy all 10'}</Text>
          </Pressable>
          <Text style={[s.dim, { marginTop: 10 }]}>Past pattern vechu eduttha numbers. Winning guarantee illa.</Text>
        </Card>
      ) : <Empty text="Numbers innum ready illa. Keezha izhuthu refresh pannunga." />}
      {!!fix && (
        <Card title="Brain Auto Fix" sub={`Last check • ${nice(fix.date)}`}>
          <Text style={s.nums}>Win {fix.wins}  •  Close {fix.close}</Text>
          <Text style={s.nums}>{fix.changes.length ? fix.changes.join('\n') : 'Maatram illa'}</Text>
          <Text style={s.dim}>Strategy mix maarum; winning chance maaraadhu.</Text>
        </Card>
      )}
      {results[0] && <Result d={results[0]} />}
    </>
  );
}

function Mine({ results, picks, report }) {
  const byDate = Object.fromEntries(results.map(r => [r.date, r]));
  let wins = 0, close = 0, expected = 0;
  const rows = picks.filter(p => byDate[p.target]).map(p => {
    const d = byDate[p.target];
    const list = p.picks.map(x => ({ ...x, ...evaluate(x.ticket, d) }));
    wins += list.filter(x => x.status === 'WIN').length;
    close += list.filter(x => x.status === 'CLOSE').length;
    expected += chance(d) * list.length;
    return { date: p.target, list };
  });
  const bt = picks[0]?.backtest;
  const [lang, setLang] = useState('text');
  return (
    <>
      <Card gold title="Brain Report">
        <View style={s.row}>
          {[['WIN', wins, C.win], ['CLOSE', close, C.close], ['RANDOM', expected.toFixed(1), C.text]].map(([k, v, c]) => (
            <View key={k} style={s.box}><Text style={[s.big, { color: c }]}>{v}</Text><Text style={s.label}>{k}</Text></View>
          ))}
        </View>
        <Text style={s.dim}>Random = summa number eduthurundha expected win. Win-la small prize-um serum.</Text>
        {bt && <Text style={s.dim}>Self-test ({bt.tested} draws): {Object.entries(bt.score).map(([k, v]) => `${k} ${v}`).join(' • ')}</Text>}
      </Card>
      {!!report && (
        <Card title="AI Analysis">
          <View style={s.row}>
            {[['text', 'Tanglish'], ['ta', 'தமிழ்'], ['en', 'English']].map(([k, label]) => (
              <Pressable key={k} onPress={() => setLang(k)} style={[s.box, { padding: 8 }, lang === k && { backgroundColor: C.gold }]}>
                <Text style={[s.pillText, lang === k && { color: C.bg }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[s.nums, { marginTop: 10 }]}>{report[lang] || report.text}</Text>
        </Card>
      )}
      {!rows.length && <Empty text="Draw mudinja apram unga picks result inga varum." />}
      {rows.slice(0, 30).map(r => (
        <Card key={r.date} title={lottery(r.date, byDate[r.date].code)} sub={nice(r.date)}>
          {r.list.map(x => (
            <View key={x.ticket} style={s.pick}>
              <Text style={[s.num, { fontSize: 17 }]}>{split(x.ticket)}</Text>
              <Text style={[s.chip, x.status === 'WIN' && { color: C.win }, x.status === 'CLOSE' && { color: C.close }]}>{x.status}</Text>
              {!!x.prize && <Text style={[s.dim, { width: '100%' }]}>{x.prize}</Text>}
            </View>
          ))}
        </Card>
      ))}
    </>
  );
}

function Search({ results }) {
  const [series, setSeries] = useState('');
  const [num, setNum] = useState('');
  const ok = series.length === 2 && num.length === 6;
  const hits = ok ? results.map(d => ({ d, r: evaluate(series + num, d) })).filter(x => x.r.status === 'WIN') : [];
  const latest = results[0];
  return (
    <>
      <Card gold title="Search Ticket" sub="Series + 6 digit number type pannunga">
        <View style={s.row}>
          <TextInput style={[s.input, { flex: 1 }]} placeholder="SR" placeholderTextColor={C.dim} maxLength={2} autoCapitalize="characters"
            value={series} onChangeText={v => setSeries(v.toUpperCase().replace(/[^A-Z]/g, ''))} />
          <TextInput style={[s.input, { flex: 2.6 }]} placeholder="123456" placeholderTextColor={C.dim} maxLength={6} keyboardType="number-pad"
            value={num} onChangeText={v => setNum(v.replace(/\D/g, ''))} />
        </View>
      </Card>
      {ok && !latest && <Empty text="Results innum load aagala." />}
      {ok && latest && (
        <>
          <Card title="Next draw chance">
            <Text style={s.big}>{(chance(latest) * 100).toFixed(1)}%</Text>
            <Text style={s.dim}>Small prize (last 4 digit) chance, sumaar. 1st prize: sumaar 1 crore-la 1. Ella ticket-kum ore chance.</Text>
          </Card>
          <Card title="Past results-la">
            {hits.length ? hits.slice(0, 20).map(({ d, r }) => (
              <Text key={d.date} style={[s.nums, { color: C.win }]}>{lottery(d.date, d.code)} ({nice(d.date)}): {r.prize}</Text>
            )) : <Text style={s.nums}>Endha draw-layum jeyikkala.</Text>}
            <Text style={s.dim}>Ticket date match aana mattum prize. Official Gazette-la confirm pannunga.</Text>
          </Card>
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  lock: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  logo: { width: 48, height: 48 },
  brand: { fontFamily: F.b, color: C.gold, fontSize: 22, letterSpacing: 5 },
  tag: { fontFamily: F.r, color: C.dim, fontSize: 11 },
  pill: { borderColor: C.line, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontFamily: F.m, color: C.gold, fontSize: 12 },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 20, padding: 18, marginBottom: 14 },
  title: { fontFamily: F.s, color: C.text, fontSize: 18 },
  dim: { fontFamily: F.r, color: C.dim, fontSize: 12, marginTop: 4 },
  label: { fontFamily: F.m, color: C.dim, fontSize: 10, letterSpacing: 1.5, marginTop: 6 },
  big: { fontFamily: F.b, color: C.soft, fontSize: 32 },
  mid: { fontFamily: F.s, color: C.text, fontSize: 16 },
  nums: { fontFamily: F.m, color: C.text, fontSize: 14, lineHeight: 24 },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  box: { flex: 1, backgroundColor: C.bg, borderRadius: 14, padding: 12, alignItems: 'center' },
  pick: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line },
  rank: { fontFamily: F.m, color: C.gold, fontSize: 12, width: 32 },
  num: { flex: 1, fontFamily: F.s, color: C.text, fontSize: 20, letterSpacing: 2 },
  chip: { fontFamily: F.m, color: C.dim, fontSize: 11 },
  copyAll: { backgroundColor: C.gold, borderRadius: 14, padding: 12, alignItems: 'center', marginTop: 14 },
  copyText: { fontFamily: F.s, color: C.bg, fontSize: 14 },
  more: { alignSelf: 'center', marginTop: 14, padding: 6 },
  warn: { fontFamily: F.r, color: C.close, fontSize: 12, textAlign: 'center' },
  input: { fontFamily: F.s, color: C.soft, fontSize: 20, textAlign: 'center', backgroundColor: C.bg, borderColor: C.line, borderWidth: 1, borderRadius: 14, paddingVertical: 12 },
  tabs: { flexDirection: 'row', gap: 6, padding: 8, borderTopWidth: 1, borderColor: C.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 14 },
  tabOn: { backgroundColor: C.card },
  tabIcon: { color: C.dim, fontSize: 18 },
  tabText: { fontFamily: F.m, color: C.dim, fontSize: 11 },
});
