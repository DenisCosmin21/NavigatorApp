// V4: what the screen shows while navigating in the app: the next turn on top,
// time / distance / arrival and the buttons at the bottom. No voice.
import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';

import {FEATURE, themed, useTheme} from './theme';
import {distanceText, maneuverIcon, type NavInfo} from './map/navMath';

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function NavigationOverlay({
  info,
  destinationName,
  rerouting,
  top,
  bottom,
  onStop,
  onRecenter,
}: {
  info: NavInfo | null;
  destinationName: string;
  rerouting: boolean;
  top: number;
  bottom: number;
  onStop: () => void;
  onRecenter: () => void;
}) {
  const s = useStyles();
  const t = useTheme();
  const next = info?.next;
  const minutes = info ? Math.max(1, Math.round(info.remainingSeconds / 60)) : null;

  return (
    <>
      <View style={[s.banner, {top: top + 8}]} accessibilityLiveRegion="polite">
        <View style={s.turn}>
          <MaterialCommunityIcons name={next ? maneuverIcon(next.maneuver) : 'flag-checkered'} size={40} color="#FFFFFF" />
        </View>
        <View style={s.bannerBody}>
          {rerouting ? (
            <Text style={s.distance}>Recalculez traseul…</Text>
          ) : (
            <>
              <Text style={s.distance}>
                {info ? distanceText(next ? next.inMeters : info.remainingMeters) : '…'}
              </Text>
              <Text style={s.instruction} numberOfLines={2}>
                {next ? next.instruction : `Destinația: ${destinationName}`}
              </Text>
            </>
          )}
        </View>
      </View>

      <View style={[s.bar, {paddingBottom: bottom}]}>
        <View style={s.barInfo}>
          <Text style={s.minutes}>{minutes !== null ? `${minutes} min` : '…'}</Text>
          <Text style={s.details} numberOfLines={1}>
            {info ? `${distanceText(info.remainingMeters)} · sosire ${clock(Date.now() + info.remainingSeconds * 1000)}` : destinationName}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Centrează pe mine" onPress={onRecenter} style={s.round} hitSlop={6}>
          <MaterialCommunityIcons name="crosshairs-gps" size={22} color={t.text} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onStop} style={({pressed}) => [s.stop, pressed && {opacity: 0.85}]}>
          <Text style={s.stopText}>Oprește</Text>
        </Pressable>
      </View>
    </>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    banner: {
      position: 'absolute',
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: '#0F766E',
      borderRadius: 22,
      padding: 14,
      elevation: 10,
      zIndex: 30,
    },
    turn: {width: 58, height: 58, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center'},
    bannerBody: {flex: 1},
    distance: {color: '#FFFFFF', fontSize: 26, fontWeight: '900'},
    instruction: {color: '#E6FFFA', fontSize: 16, fontWeight: '700', marginTop: 2, lineHeight: 21},
    bar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: t.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 14,
      paddingHorizontal: 16,
      elevation: 12,
      zIndex: 30,
    },
    barInfo: {flex: 1},
    minutes: {color: FEATURE.stats, fontSize: 24, fontWeight: '900'},
    details: {color: t.soft, fontSize: 14, fontWeight: '700', marginTop: 2},
    round: {width: 46, height: 46, borderRadius: 23, backgroundColor: t.button, alignItems: 'center', justifyContent: 'center'},
    stop: {backgroundColor: FEATURE.sos, borderRadius: 23, height: 46, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center'},
    stopText: {color: '#FFFFFF', fontSize: 15, fontWeight: '900'},
  }),
);
