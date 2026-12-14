// Panels are bottom sheets over the map: they spring up, the map stays visible above them,
// and a tap on the map or a swipe down on the handle closes them.
import React, {useEffect, useRef} from 'react';
import {
  Animated,
  Appearance,
  Keyboard,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {FEATURE, palettes, useTheme, type Palette} from './theme';

export function Panel({
  title,
  close,
  children,
  color = FEATURE.parking,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  color?: string;
}) {
  const t = useTheme();
  const {height} = useWindowDimensions();
  const {bottom} = useSafeAreaInsets();
  const y = useRef(new Animated.Value(height)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const [keyboard, setKeyboard] = React.useState(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', e => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(y, {toValue: 0, damping: 20, stiffness: 190, mass: 0.9, useNativeDriver: true}),
      Animated.timing(fade, {toValue: 1, duration: 220, useNativeDriver: true}),
    ]).start();
  }, [y, fade]);

  const dismiss = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(y, {toValue: height, duration: 220, useNativeDriver: true}),
      Animated.timing(fade, {toValue: 0, duration: 200, useNativeDriver: true}),
    ]).start(() => close());
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  const drag = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6,
      onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 120 || g.vy > 1.1) dismissRef.current();
        else Animated.spring(y, {toValue: 0, damping: 18, stiffness: 220, useNativeDriver: true}).start();
      },
    }),
  ).current;

  return (
    <Modal transparent statusBarTranslucent animationType="none" onRequestClose={dismiss}>
      <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: t.scrim, opacity: fade}]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Închide" />
      </Animated.View>
      <Animated.View
        style={[
          sheet.box,
          {maxHeight: height * 0.9 - keyboard, bottom: keyboard, backgroundColor: t.bg, paddingBottom: keyboard ? 0 : bottom, transform: [{translateY: y}]},
        ]}>
        <View {...drag.panHandlers} style={sheet.header}>
          <View style={[sheet.grab, {backgroundColor: t.line}]} />
          <View style={sheet.titleRow}>
            <View style={[sheet.dot, {backgroundColor: color}]} />
            <Text style={[sheet.title, {color: t.text}]}>{title}</Text>
            <TouchableOpacity
              onPress={dismiss}
              accessibilityLabel="Închide"
              style={[sheet.close, {backgroundColor: t.field}]}>
              <Text style={[sheet.closeText, {color: t.soft}]}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView style={sheet.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={sheet.content}>
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/** Button; primary takes the panel's feature color (or blue). */
export function Btn({
  label,
  press,
  primary = false,
  disabled = false,
  color,
}: {
  label: string;
  press: () => void;
  primary?: boolean;
  disabled?: boolean;
  color?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) => Animated.spring(scale, {toValue: value, speed: 40, bounciness: 8, useNativeDriver: true}).start();
  return (
    <Animated.View style={{transform: [{scale}]}}>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={disabled}
        onPress={press}
        onPressIn={() => to(0.96)}
        onPressOut={() => to(1)}
        activeOpacity={0.85}
        style={[ui.button, (primary || color) && {backgroundColor: color ?? FEATURE.parking}, disabled && {opacity: 0.52}]}>
        <Text style={[ui.btn, (primary || color) ? {color: '#FFFFFF'} : null]}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const make = (t: Palette) =>
  StyleSheet.create({
    row: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderColor: t.line},
    back: {color: t.link, fontSize: 17, fontWeight: '700', paddingVertical: 8, paddingRight: 22},
    title: {fontSize: 21, color: t.text, fontWeight: '800', flex: 1},
    text: {fontSize: 15, color: t.soft, lineHeight: 22, marginVertical: 6},
    head: {color: t.text, fontWeight: '700', fontSize: 18, marginTop: 16, marginBottom: 6},
    wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
    card: {padding: 14, backgroundColor: t.card, borderRadius: 18, marginVertical: 7},
    input: {backgroundColor: t.field, color: t.text, padding: 14, fontSize: 16, borderRadius: 12, marginVertical: 8},
    button: {
      backgroundColor: t.button,
      paddingVertical: 13,
      paddingHorizontal: 14,
      borderRadius: 14,
      marginVertical: 4,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 46,
    },
    btn: {color: t.text, fontWeight: '700', fontSize: 15, textAlign: 'center'},
  });

const built = {dark: make(palettes.dark), light: make(palettes.light)};
/** Shared panel styles; they follow the phone's light/dark setting at render time. */
export const ui = new Proxy({} as ReturnType<typeof make>, {
  get: (_, key: string) => built[Appearance.getColorScheme() === 'light' ? 'light' : 'dark'][key as keyof ReturnType<typeof make>],
});

const sheet = StyleSheet.create({
  box: {position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden'},
  header: {paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6},
  grab: {width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  dot: {width: 12, height: 12, borderRadius: 6},
  title: {fontSize: 22, fontWeight: '800', flex: 1},
  close: {width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
  closeText: {fontSize: 16, fontWeight: '700'},
  scroll: {flexShrink: 1},
  content: {paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40},
});
