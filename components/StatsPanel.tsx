// V3: trip statistics (everything stays on this phone).
import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {Alert} from './ui/Dialog';

import {Btn, Panel} from './Panel';
import {FEATURE, themed} from './theme';
import type {Stats} from './map/tripMath';

const CHART_HEIGHT = 110;

function hours(minutes: number) {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

function Bar({value, max, label, today}: {value: number; max: number; label: string; today: boolean}) {
  const s = useStyles();
  const grow = useRef(new Animated.Value(0)).current;
  const target = max > 0 ? Math.max(value / max, value > 0 ? 0.06 : 0) : 0;
  useEffect(() => {
    Animated.spring(grow, {toValue: target, damping: 16, stiffness: 140, useNativeDriver: false}).start();
  }, [grow, target]);
  return (
    <View style={s.barColumn}>
      <Text style={s.barValue}>{value >= 0.1 ? value.toFixed(value < 10 ? 1 : 0) : ''}</Text>
      <View style={s.barTrack}>
        <Animated.View
          style={[
            s.bar,
            today && s.barToday,
            {height: grow.interpolate({inputRange: [0, 1], outputRange: [0, CHART_HEIGHT]})},
          ]}
        />
      </View>
      <Text style={[s.barLabel, today && s.barLabelToday]}>{label}</Text>
    </View>
  );
}

function Tile({value, label}: {value: string; label: string}) {
  const s = useStyles();
  return (
    <View style={s.tile}>
      <Text style={s.tileValue}>{value}</Text>
      <Text style={s.tileLabel}>{label}</Text>
    </View>
  );
}

export function StatsPanel({stats, parkings, close, reset}: {stats: Stats; parkings: number; close: () => void; reset: () => void}) {
  const s = useStyles();
  const max = Math.max(...stats.week.map(d => d.km));
  const empty = stats.weekKm < 0.1 && stats.trips === 0;

  return (
    <Panel title="Statistici" close={close} color={FEATURE.stats}>
      <View style={s.hero}>
        <Text style={s.heroLabel}>Ultimele 7 zile</Text>
        <Text style={s.heroValue}>{stats.weekKm.toFixed(stats.weekKm < 10 ? 1 : 0)} km</Text>
        <Text style={s.heroSub}>{hours(stats.weekMinutes)} la volan</Text>
        <View style={s.chart}>
          {stats.week.map(day => (
            <Bar key={day.key} value={day.km} max={max} label={day.label} today={day.today} />
          ))}
        </View>
      </View>

      <View style={s.grid}>
        <Tile value={String(stats.trips)} label="călătorii pornite" />
        <Tile value={stats.longestKm ? `${stats.longestKm.toFixed(1)} km` : '–'} label="cea mai lungă" />
        <Tile value={stats.averageSpeed ? `${Math.round(stats.averageSpeed)} km/h` : '–'} label="viteză medie" />
        <Tile value={String(parkings)} label="parcări salvate" />
      </View>

      {stats.top.length > 0 && (
        <View style={s.section}>
          <Text style={s.heading}>Cele mai frecvente destinații</Text>
          {stats.top.map((place, i) => (
            <View key={place.name} style={s.row}>
              <Text style={s.rank}>{i + 1}</Text>
              <Text style={s.place} numberOfLines={1}>
                {place.name}
              </Text>
              <Text style={s.count}>{place.count}×</Text>
            </View>
          ))}
        </View>
      )}

      {(stats.busiestDay || stats.busiestHour) && (
        <View style={s.section}>
          <Text style={s.heading}>Obiceiuri</Text>
          {stats.busiestDay && <Text style={s.line}>Ziua cu cele mai multe drumuri: {stats.busiestDay}</Text>}
          {stats.busiestHour && <Text style={s.line}>Ora cea mai obișnuită: {stats.busiestHour}</Text>}
        </View>
      )}

      <Text style={s.note}>
        {empty
          ? 'Încă nu am date. Kilometrii se adună cât aplicația e deschisă și te deplasezi cu viteză de mașină.'
          : 'Totul rămâne pe telefon. Kilometrii se numără cât aplicația e deschisă.'}
      </Text>
      <Btn
        label="Șterge statisticile"
        press={() =>
          Alert.alert('Ștergi statisticile?', 'Se pierd kilometrii și istoricul călătoriilor de pe acest telefon.', [
            {text: 'Anulează', style: 'cancel'},
            {text: 'Șterge', style: 'destructive', onPress: reset},
          ])
        }
      />
    </Panel>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    hero: {backgroundColor: t.card, borderRadius: 20, padding: 16},
    heroLabel: {color: t.muted, fontSize: 13, fontWeight: '700'},
    heroValue: {color: FEATURE.stats, fontSize: 38, fontWeight: '900', marginTop: 2},
    heroSub: {color: t.soft, fontSize: 14},
    chart: {flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 14},
    barColumn: {flex: 1, alignItems: 'center'},
    barValue: {color: t.muted, fontSize: 11, height: 16},
    barTrack: {height: CHART_HEIGHT, width: '100%', justifyContent: 'flex-end'},
    bar: {width: '100%', borderRadius: 8, backgroundColor: FEATURE.stats + '66'},
    barToday: {backgroundColor: FEATURE.stats},
    barLabel: {color: t.muted, fontSize: 12, fontWeight: '700', marginTop: 6},
    barLabelToday: {color: t.text},
    grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12},
    tile: {width: '48%', flexGrow: 1, backgroundColor: t.card, borderRadius: 18, padding: 14},
    tileValue: {color: t.text, fontSize: 22, fontWeight: '900'},
    tileLabel: {color: t.muted, fontSize: 12.5, marginTop: 2},
    section: {marginTop: 18},
    heading: {color: t.text, fontSize: 16, fontWeight: '800', marginBottom: 8},
    row: {flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.card, borderRadius: 14, padding: 12, marginBottom: 6},
    rank: {color: FEATURE.stats, fontSize: 16, fontWeight: '900', width: 18},
    place: {flex: 1, color: t.text, fontSize: 15, fontWeight: '700'},
    count: {color: t.muted, fontSize: 14, fontWeight: '700'},
    line: {color: t.soft, fontSize: 14, marginBottom: 4},
    note: {color: t.muted, fontSize: 12.5, marginVertical: 16, textAlign: 'center'},
  }),
);
