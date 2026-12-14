// The corner ball: one tap throws the feature balls around it on two arcs, with a stagger and
// a spring; a tap on the map (or on the ball again) pulls them back.
import React, {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {FEATURE, useTheme} from '../theme';

export type MenuItem = {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string;
  badge?: number | boolean;
  onPress: () => void;
};

const BALL = 64;
const SAT = 54;
const RINGS = [112, 206];

/** Where item i sits (dx, dy from the ball's center): 2 on the inner ring, the rest on the outer one. */
function spot(index: number, count: number) {
  const inner = count <= 3 ? count : 2;
  const ring = index < inner ? 0 : 1;
  const onRing = ring === 0 ? inner : count - inner;
  const k = ring === 0 ? index : index - inner;
  const angle = ((180 + ((k + 0.5) * 90) / onRing) * Math.PI) / 180;
  return {x: Math.cos(angle) * RINGS[ring], y: Math.sin(angle) * RINGS[ring]};
}

export function RadialMenu({items, bottom, badge, hidden}: {items: MenuItem[]; bottom: number; badge?: boolean; hidden?: boolean}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const spin = useRef(new Animated.Value(0)).current;
  const scrim = useRef(new Animated.Value(0)).current;
  const sats = useRef(items.map(() => new Animated.Value(0))).current;
  // First runs: a bubble points at the ball until it has been opened once.
  const [hint, setHint] = useState(false);
  const hintFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      AsyncStorage.getItem(HINT_KEY)
        .then(seen => {
          if (!alive || seen) return;
          setHint(true);
          Animated.timing(hintFade, {toValue: 1, duration: 300, useNativeDriver: true}).start();
        })
        .catch(() => {});
    }, 1800);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [hintFade]);

  const toggle = () => {
    if (hint) {
      setHint(false);
      AsyncStorage.setItem(HINT_KEY, '1').catch(() => {});
    }
    setOpen(value => !value);
  };

  useEffect(() => {
    Animated.parallel([
      Animated.spring(spin, {toValue: open ? 1 : 0, damping: 12, stiffness: 180, useNativeDriver: true}),
      Animated.timing(scrim, {toValue: open ? 1 : 0, duration: 220, useNativeDriver: true}),
      Animated.stagger(
        open ? 40 : 20,
        (open ? sats : [...sats].reverse()).map(value =>
          open
            ? Animated.spring(value, {toValue: 1, damping: 11, stiffness: 170, mass: 0.8, useNativeDriver: true})
            : Animated.timing(value, {toValue: 0, duration: 140, useNativeDriver: true}),
        ),
      ),
    ]).start();
  }, [open, spin, scrim, sats]);

  const choose = (item: MenuItem) => {
    setOpen(false);
    item.onPress();
  };

  // Hidden while navigating (hooks above still run, so the menu keeps its state).
  if (hidden) return null;

  return (
    <>
      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFill, {backgroundColor: t.scrim, opacity: scrim}]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Închide meniul" />
      </Animated.View>

      {items.map((item, index) => {
        const {x, y} = spot(index, items.length);
        const progress = sats[index];
        return (
          <Animated.View
            key={item.key}
            pointerEvents={open ? 'box-none' : 'none'}
            style={[
              styles.satWrap,
              {
                bottom: bottom + (BALL - SAT) / 2,
                opacity: progress.interpolate({inputRange: [0, 0.3, 1], outputRange: [0, 1, 1]}),
                transform: [
                  {translateX: progress.interpolate({inputRange: [0, 1], outputRange: [0, x]})},
                  {translateY: progress.interpolate({inputRange: [0, 1], outputRange: [0, y]})},
                  {scale: progress.interpolate({inputRange: [0, 1], outputRange: [0.3, 1]})},
                ],
              },
            ]}>
            <Pressable
              onPress={() => choose(item)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              style={({pressed}) => [styles.sat, {backgroundColor: item.color, transform: [{scale: pressed ? 0.9 : 1}]}]}>
              <MaterialCommunityIcons name={item.icon} size={26} color="#FFFFFF" />
              {item.badge ? (
                <View style={styles.badge}>
                  {typeof item.badge === 'number' ? <Text style={styles.badgeText}>{item.badge}</Text> : null}
                </View>
              ) : null}
            </Pressable>
            <Text style={[styles.label, {color: t.dark ? '#FFFFFF' : t.text}]} numberOfLines={1}>
              {item.label}
            </Text>
          </Animated.View>
        );
      })}

      {hint && !open ? (
        <Animated.View pointerEvents="none" style={[styles.hint, {bottom: bottom + BALL / 2 - 21, opacity: hintFade}]}>
          <Text style={styles.hintText}>Toate funcțiile sunt aici</Text>
          <View style={styles.hintTail} />
        </Animated.View>
      ) : null}

      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Închide meniul' : 'Meniu: prieteni, parcare, favorite, alarme, statistici, funcții'}
        style={({pressed}) => [styles.ball, {bottom, transform: [{scale: pressed ? 0.92 : 1}]}]}>
        <Animated.View
          style={{transform: [{rotate: spin.interpolate({inputRange: [0, 1], outputRange: ['0deg', '135deg']})}]}}>
          <MaterialCommunityIcons name="plus" size={34} color="#FFFFFF" />
        </Animated.View>
        {badge && !open ? <View style={[styles.badge, styles.ballBadge]} /> : null}
      </Pressable>
    </>
  );
}

const HINT_KEY = '@navigator_hint_menu_v1';

const styles = StyleSheet.create({
  hint: {
    position: 'absolute',
    right: 18 + BALL + 12,
    height: 42,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    paddingHorizontal: 16,
    elevation: 9,
  },
  hintText: {color: '#111827', fontSize: 14, fontWeight: '800'},
  hintTail: {
    position: 'absolute',
    right: -6,
    top: 15,
    width: 12,
    height: 12,
    backgroundColor: '#FFFFFF',
    transform: [{rotate: '45deg'}],
  },
  ball: {
    position: 'absolute',
    right: 18,
    width: BALL,
    height: BALL,
    borderRadius: BALL / 2,
    backgroundColor: FEATURE.accent,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: {width: 0, height: 4},
  },
  satWrap: {position: 'absolute', right: 18 + (BALL - SAT) / 2, width: SAT, alignItems: 'center'},
  sat: {
    width: SAT,
    height: SAT,
    borderRadius: SAT / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: {width: 0, height: 3},
  },
  label: {
    position: 'absolute',
    top: SAT + 3,
    left: (SAT - 90) / 2,
    width: 90,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 3,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#E11D48',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {color: '#FFFFFF', fontSize: 10, fontWeight: '900'},
  ballBadge: {minWidth: 14, height: 14, top: 2, right: 2},
});
