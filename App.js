import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Pressable, RefreshControl, StyleSheet, StatusBar as RNStatusBar } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { evaluate, chance } from './brain';

// Unga GitHub repo (public-a irukkanum)
const BASE = 'https://raw.githubusercontent.com/anandh2008/hope/main/data/';

const C = { gold: '#E9C46A', text: '#F6F1E7', dim: '#A9A3C2', card: '#1B1440', line: '#4A3B86', win: '#4ADE80', close: '#FBBF24' };
const TABS = ['Home', 'My Numbers', 'Search', 'Results'];

export default function App() {
  const [tab, setTab] = useState('Home');
  const [data, setData] = useState({ results: [], picks: [] });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [results, picks] = await Promise.all(['results', 'picks'].map(async n => {
        const r = await fetch(`${BASE}${n}.json?t=${Date.now()}`);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }));
      setData({ results, picks });
      setNote('');
      await AsyncStorage.setItem('hope', JSON.stringify({ results, picks }));
    } catch (e) { setNote('Update aagala (' + e.message + '). Pazhaya data kaattudhu.'); }
    setBusy(false);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('hope').then(s => s && setData(JSON.parse(s))).catch(() => {}).finally(refresh);
    const id = setInterval(refresh, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [refresh]);

  return (
    <LinearGradient colors={['#2A1A5E', '#0B0720']} style={s.root}>
      <StatusBar style="light" />
      <Text style={s.logo}>♛ HOPE</Text>
      {!!note && <Text style={s.warn}>{note}</Text>}
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={C.gold} />}>
        {tab === 'Home' && <Home {...data} />}
        {tab === 'My Numbers' && <Mine {...data} />}
        {tab === 'Search' && <Search {...data} />}
        {tab === 'Results' && data.results.slice(0, 60).map(d => <Result key={d.date} d={d} />)}
      </ScrollView>
      <View style={s.tabs}>
        {TABS.map(t => (
          <Pressable key={t} onPress={() => setTab(t)} style={s.tab}>
            <Text style={{ color: tab === t ? C.gold : C.dim, fontWeight: '700' }}>{t}</Text>
          </Pressable>
        ))}
      </View>
    </LinearGradient>
  );
}

const Card = ({ title, children }) => (
  <View style={s.card}><Text style={s.title}>{title}</Text>{children}</View>
);

function Result({ d }) {
  return (
    <Card title={`${d.date}  ${d.code}`}>
      <Text style={s.big}>{d.first}</Text>
      <Text style={s.dim}>2nd {d.second || '-'}   3rd {d.third || '-'}</Text>
      {Object.entries(d.tiers || {}).map(([k, v]) => <Text key={k} style={s.text}>{k}: {v.join(' ')}</Text>)}
      <Text style={s.dim}>{d.verified ? '✓ Verified' : '1 source mattum'} · {d.source}</Text>
    </Card>
  );
}

function Home({ results, picks }) {
  const next = picks[0];
  return (
    <>
      {next ? (
        <Card title={`Draw ${next.target} - Hope 10`}>
          {next.picks.map((p, i) => (
            <View key={p.ticket} style={s.row}>
              <Text style={s.num}>{i + 1}. {p.ticket.slice(0, 2)} {p.ticket.slice(2)}</Text>
              <Text style={s.dim}>{p.how}</Text>
            </View>
          ))}
          <Text style={s.warn}>Lottery random draw. Idhu past pattern vechu eduttha numbers, winning guarantee illa.</Text>
        </Card>
      ) : <Text style={s.text}>Numbers innum ready illa. Pull down pannunga.</Text>}
      {results[0] && <Result d={results[0]} />}
    </>
  );
}

function Mine({ results, picks }) {
  const byDate = Object.fromEntries(results.map(r => [r.date, r]));
  const done = picks.filter(p => byDate[p.target]);
  let wins = 0, close = 0, expected = 0, total = 0;
  const rows = done.map(p => {
    const d = byDate[p.target];
    const list = p.picks.map(x => ({ ...x, ...evaluate(x.ticket, d) }));
    wins += list.filter(x => x.status === 'WIN').length;
    close += list.filter(x => x.status === 'CLOSE').length;
    expected += chance(d) * list.length;
    total += list.length;
    return { date: p.target, list };
  });
  const bt = picks[0]?.backtest;
  return (
    <>
      <Card title="Brain Report">
        <Text style={s.text}>Numbers: {total}   Win: {wins}   Close: {close}</Text>
        <Text style={s.text}>Random-a eduthurundha expected win: {expected.toFixed(1)}</Text>
        <Text style={s.dim}>Win = prize list-la match (small prize-um serthu). Close = 1 digit miss.</Text>
        {bt && <Text style={s.dim}>Self-test ({bt.tested} draws): {Object.entries(bt.score).map(([k, v]) => `${k} ${v}`).join(', ')}</Text>}
      </Card>
      {rows.slice(0, 30).map(r => (
        <Card key={r.date} title={r.date}>
          {r.list.map(x => (
            <Text key={x.ticket} style={[s.text, x.status === 'WIN' && { color: C.win }, x.status === 'CLOSE' && { color: C.close }]}>
              {x.ticket}  {x.status}  {x.prize}
            </Text>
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
      <Card title="Search Ticket">
        <TextInput style={s.input} placeholder="Series (SR)" placeholderTextColor={C.dim} maxLength={2} autoCapitalize="characters"
          value={series} onChangeText={v => setSeries(v.toUpperCase().replace(/[^A-Z]/g, ''))} />
        <TextInput style={s.input} placeholder="6 digit number" placeholderTextColor={C.dim} maxLength={6} keyboardType="number-pad"
          value={num} onChangeText={v => setNum(v.replace(/\D/g, ''))} />
      </Card>
      {ok && latest && (
        <>
          <Card title="Next draw chance">
            <Text style={s.text}>Small prize (last 4 digit): sumaar {(chance(latest) * 100).toFixed(1)}%</Text>
            <Text style={s.text}>1st prize: sumaar 1 crore-la 1</Text>
            <Text style={s.dim}>Ella ticket-kum ore chance. Endha app-um oru ticket jeyikkum-nu solla mudiyadhu.</Text>
          </Card>
          <Card title="Pazhaya results-la">
            {hits.length ? hits.slice(0, 20).map(({ d, r }) => (
              <Text key={d.date} style={[s.text, { color: C.win }]}>{d.date} {d.code}: {r.prize}</Text>
            )) : <Text style={s.text}>Indha number endha draw-layum jeyikkala.</Text>}
            <Text style={s.dim}>Unga ticket date-ku match aana mattum prize. Official Gazette-la confirm pannunga.</Text>
          </Card>
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, paddingTop: RNStatusBar.currentHeight || 40 },
  logo: { color: C.gold, fontSize: 30, fontWeight: '800', textAlign: 'center', letterSpacing: 6, paddingVertical: 10 },
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 14 },
  title: { color: C.gold, fontSize: 17, fontWeight: '700', marginBottom: 8 },
  big: { color: C.text, fontSize: 32, fontWeight: '800' },
  num: { color: C.text, fontSize: 21, fontWeight: '700', letterSpacing: 2, paddingVertical: 3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  text: { color: C.text, marginVertical: 2 },
  dim: { color: C.dim, fontSize: 12, marginTop: 6 },
  warn: { color: C.close, fontSize: 12, textAlign: 'center', marginTop: 8 },
  input: { color: C.text, borderColor: C.gold, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 20, marginBottom: 10 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: '#0B0720', paddingBottom: 34 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
});
