// V3: app-styled replacements for the system Alert dialog and a short message (toast).
// `Alert.alert(title, message, buttons)` keeps the React Native signature, so screens only
// change their import. <DialogHost /> and <ToastHost /> are mounted once, in App.tsx.
import React, {useEffect, useRef, useState} from 'react';
import {Alert as SystemAlert, Animated, Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MaterialCommunityIcons} from '@expo/vector-icons';

import {FEATURE, themed, useTheme} from '../theme';

type Button = {text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void};
type DialogData = {title: string; message?: string; buttons: Button[]};

let showDialog: ((d: DialogData) => void) | null = null;

export const Alert = {
  alert(title: string, message?: string, buttons?: Button[]) {
    const list = buttons && buttons.length ? buttons : [{text: 'OK'}];
    if (showDialog) showDialog({title, message, buttons: list});
    else SystemAlert.alert(title, message, list);
  },
};

export function DialogHost() {
  const s = useDialogStyles();
  const t = useTheme();
  const [queue, setQueue] = useState<DialogData[]>([]);
  const current = queue[0];

  useEffect(() => {
    showDialog = d => setQueue(q => [...q, d]);
    return () => {
      showDialog = null;
    };
  }, []);

  const press = (button?: Button) => {
    setQueue(q => q.slice(1));
    // After the dialog is gone, so a button may open another one.
    if (button?.onPress) setTimeout(button.onPress, 0);
  };

  if (!current) return null;
  const cancel = current.buttons.find(b => b.style === 'cancel');
  const stacked = current.buttons.length > 2;
  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => press(cancel ?? (current.buttons.length === 1 ? current.buttons[0] : undefined))}>
      <View style={s.scrim}>
        <View style={s.card} accessibilityRole="alert">
          <Text style={s.title}>{current.title}</Text>
          {current.message ? <Text style={s.message}>{current.message}</Text> : null}
          <View style={[s.buttons, stacked && s.stacked]}>
            {current.buttons.map((b, i) => {
              const main = b.style !== 'cancel' && i === current.buttons.length - 1;
              const color = b.style === 'destructive' ? FEATURE.sos : FEATURE.accent;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => press(b)}
                  style={({pressed}) => [
                    s.button,
                    !stacked && s.flex,
                    main ? {backgroundColor: color} : {backgroundColor: t.button},
                    pressed && {opacity: 0.8},
                  ]}>
                  <Text style={[s.buttonText, main ? {color: '#FFFFFF'} : b.style === 'destructive' ? {color} : null]}>
                    {b.text ?? 'OK'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

type ToastData = {text: string; icon?: string; color?: string; action?: {label: string; onPress: () => void}; id: number};
let showToast: ((d: ToastData) => void) | null = null;
let toastId = 0;

/** A short message at the top of the screen; with `action`, a button such as „Anulează”. */
export function toast(text: string, options: Omit<ToastData, 'text' | 'id'> = {}) {
  if (showToast) showToast({text, ...options, id: ++toastId});
}

export function ToastHost() {
  const s = useDialogStyles();
  const {top} = useSafeAreaInsets();
  const [current, setCurrent] = useState<ToastData | null>(null);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    showToast = setCurrent;
    return () => {
      showToast = null;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    fade.setValue(0);
    Animated.timing(fade, {toValue: 1, duration: 200, useNativeDriver: true}).start();
    const timer = setTimeout(
      () => Animated.timing(fade, {toValue: 0, duration: 250, useNativeDriver: true}).start(() => setCurrent(c => (c?.id === current.id ? null : c))),
      current.action ? 5000 : 2600,
    );
    return () => clearTimeout(timer);
  }, [current, fade]);

  if (!current) return null;
  const color = current.color ?? FEATURE.accent;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.toastWrap, {top: top + 72, opacity: fade, transform: [{translateY: fade.interpolate({inputRange: [0, 1], outputRange: [-10, 0]})}]}]}>
      <View style={[s.toast, {borderColor: color}]} accessibilityLiveRegion="polite">
        <MaterialCommunityIcons name={(current.icon ?? 'information') as never} size={20} color={color} />
        <Text style={s.toastText}>{current.text}</Text>
        {current.action ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              const act = current.action;
              setCurrent(null);
              act?.onPress();
            }}>
            <Text style={[s.toastAction, {color}]}>{current.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const useDialogStyles = themed(t =>
  StyleSheet.create({
    scrim: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 28},
    card: {width: '100%', maxWidth: 420, backgroundColor: t.bg, borderRadius: 24, padding: 22, elevation: 12},
    title: {color: t.text, fontSize: 19, fontWeight: '800'},
    message: {color: t.soft, fontSize: 15, lineHeight: 21, marginTop: 8},
    buttons: {flexDirection: 'row', gap: 10, marginTop: 20},
    stacked: {flexDirection: 'column-reverse'},
    flex: {flex: 1},
    button: {borderRadius: 14, paddingVertical: 13, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', minHeight: 46},
    buttonText: {color: t.text, fontSize: 15, fontWeight: '800', textAlign: 'center'},
    toastWrap: {position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 50, elevation: 50},
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      maxWidth: 480,
      backgroundColor: t.chrome,
      borderWidth: 1.5,
      borderRadius: 22,
      paddingVertical: 11,
      paddingHorizontal: 16,
      elevation: 8,
    },
    toastText: {flexShrink: 1, color: t.text, fontSize: 14.5, fontWeight: '700'},
    toastAction: {fontSize: 14.5, fontWeight: '900', marginLeft: 4},
  }),
);
