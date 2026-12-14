// V3: "Ești bine?" after a likely crash. Without an answer in 30 s, SOS starts by itself.
import React, {useEffect, useRef, useState} from 'react';
import {Modal, StyleSheet, Text, TouchableOpacity, Vibration, View} from 'react-native';

export const CRASH_COUNTDOWN_S = 30;

export function CrashAlert({onOk, onSos}: {onOk: () => void; onSos: () => void}) {
  const [left, setLeft] = useState(CRASH_COUNTDOWN_S);
  const fired = useRef(false);
  const sos = useRef(onSos);
  sos.current = onSos;

  useEffect(() => {
    Vibration.vibrate([0, 700, 400, 700], true);
    const timer = setInterval(() => setLeft(value => Math.max(0, value - 1)), 1000);
    return () => {
      clearInterval(timer);
      Vibration.cancel();
    };
  }, []);

  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      sos.current();
    }
  }, [left]);

  return (
    <Modal transparent animationType="fade" onRequestClose={onOk}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Ești bine?</Text>
          <Text style={styles.text}>Telefonul a simțit un impact puternic în mers.</Text>
          <Text style={styles.count}>{left}</Text>
          <Text style={styles.text}>Dacă nu răspunzi, prietenii primesc SOS cu locația ta.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={onOk} style={[styles.button, styles.ok]}>
            <Text style={styles.buttonText}>Sunt bine</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              if (fired.current) return;
              fired.current = true;
              onSos();
            }}
            style={[styles.button, styles.sos]}>
            <Text style={styles.buttonText}>Trimite SOS acum</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: 'rgba(4,10,24,0.88)', justifyContent: 'center', padding: 24},
  card: {backgroundColor: '#102342', borderRadius: 26, padding: 26, borderWidth: 2, borderColor: '#D7263D', alignItems: 'center'},
  title: {color: 'white', fontSize: 30, fontWeight: '900', marginBottom: 8},
  text: {color: '#BECEE6', fontSize: 16, lineHeight: 23, textAlign: 'center', marginVertical: 4},
  count: {color: '#FF5A6E', fontSize: 76, fontWeight: '900', marginVertical: 8},
  button: {alignSelf: 'stretch', borderRadius: 18, paddingVertical: 17, alignItems: 'center', marginTop: 12},
  ok: {backgroundColor: '#1FA971'},
  sos: {backgroundColor: '#D7263D'},
  buttonText: {color: 'white', fontSize: 18, fontWeight: '800'},
});
