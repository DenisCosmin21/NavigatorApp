// V3 "Funcții": every optional feature in one place, as colored cards with a switch,
// plus shortcuts (SOS contacts, alarms, widget, account, the intro again).
import React, {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import {Alert} from './ui/Dialog';
import {MaterialCommunityIcons} from '@expo/vector-icons';

import {Panel} from './Panel';
import {FEATURE, themed} from './theme';
import {
  isDestinationHistoryEnabled,
  setDestinationHistoryEnabled,
} from '../services/authService';
import {pinHomeScreenWidget} from '../services/preferencesService';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function FeaturesPanel({
  uid,
  close,
  crash,
  parkingTimer,
  arrivalNotify,
  zoneAlerts,
  placesCount,
  openPlaces,
  openSos,
  openAlarms,
  openAccount,
  replayIntro,
}: {
  uid: string | undefined;
  close: () => void;
  crash: {enabled: boolean; setEnabled: (on: boolean) => void};
  parkingTimer: {enabled: boolean; setEnabled: (on: boolean) => void};
  arrivalNotify: {enabled: boolean; setEnabled: (on: boolean) => void};
  zoneAlerts: {enabled: boolean; setEnabled: (on: boolean) => void};
  placesCount: number;
  openPlaces: () => void;
  openSos: () => void;
  openAlarms: () => void;
  openAccount: () => void;
  replayIntro: () => void;
}) {
  const s = useStyles();
  const [history, setHistory] = useState(false);

  useEffect(() => {
    if (!uid) {
      return;
    }
    let active = true;
    isDestinationHistoryEnabled(uid)
      .then(enabled => {
        if (active) {
          setHistory(enabled);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid]);

  const changeHistory = (on: boolean) => {
    if (!uid) {
      Alert.alert(
        'Istoric destinații',
        'Conectează-te ca să salvezi destinațiile în cont.',
      );
      return;
    }
    setHistory(on);
    setDestinationHistoryEnabled(uid, on).catch(() => {});
  };

  const addWidget = async () => {
    const result = await pinHomeScreenWidget();
    if (result === 'added') {
      Alert.alert('Widget', 'Widgetul e deja pe ecranul telefonului.');
    } else if (result !== 'asked') {
      Alert.alert(
        'Adaugă widgetul',
        'Ține apăsat pe ecranul telefonului → Widgeturi → Navigator, apoi trage-l unde vrei.',
      );
    }
  };

  return (
    <Panel title="Funcții" close={close} color={FEATURE.features}>
      <Text style={s.lead}>Alege ce face aplicația pentru tine.</Text>
      <Toggle
        icon="car-emergency"
        color={FEATURE.sos}
        title="Detectare accident"
        text="„Ești bine?” după un impact puternic în mers"
        value={crash.enabled}
        onChange={crash.setEnabled}
      />
      <Toggle
        icon="timer-sand"
        color={FEATURE.parking}
        title="Timer parcare"
        text="„Plătit până la” și te anunț cu 10 min înainte"
        value={parkingTimer.enabled}
        onChange={parkingTimer.setEnabled}
      />
      <Toggle
        icon="map-marker-check"
        color={FEATURE.stats}
        title="Am ajuns"
        text="Prietenii află când ajungi la destinația pe care ai partajat-o"
        value={arrivalNotify.enabled}
        onChange={arrivalNotify.setEnabled}
      />
      <Toggle
        icon="map-marker-radius"
        color={FEATURE.home}
        title="Alertă de zonă"
        text={placesCount ? `Cine te vede pe hartă află când ajungi sau pleci din cele ${placesCount} locuri` : 'Adaugă-ți locurile (Acasă, Birou) din „Locurile mele”'}
        value={zoneAlerts.enabled}
        onChange={zoneAlerts.setEnabled}
      />
      <Toggle
        icon="history"
        color={FEATURE.friends}
        title="Istoric destinații"
        text={uid ? 'Pentru scurtături și statistici' : 'Disponibil după conectare'}
        value={history}
        onChange={changeHistory}
      />

      <View style={s.grid}>
        <Tile icon="home-map-marker" color={FEATURE.home} title="Locurile mele" text={placesCount ? `${placesCount} salvate` : 'Acasă, Birou…'} onPress={openPlaces} />
        <Tile icon="phone-alert" color={FEATURE.sos} title="Contacte SOS" text="Cine primește SMS-ul" onPress={openSos} />
        <Tile icon="alarm" color={FEATURE.alarms} title="Alarme" text="Trezește-mă la stație" onPress={openAlarms} />
        <Tile icon="widgets" color={FEATURE.home} title="Widget" text="Adaugă pe ecran" onPress={addWidget} />
        <Tile icon="account-circle" color={FEATURE.parking} title="Cont și prieteni" text={uid ? 'Profil, username' : 'Conectează-te'} onPress={openAccount} />
        <Tile icon="play-circle" color={FEATURE.accent} title="Prezentarea" text="Revezi ecranele de start" onPress={replayIntro} />
      </View>
      <Text style={s.note}>Tema urmează modul luminos sau întunecat al telefonului.</Text>
    </Panel>
  );
}

function Toggle({icon, color, title, text, value, onChange}: {icon: Icon; color: string; title: string; text: string; value: boolean; onChange: (on: boolean) => void}) {
  const s = useStyles();
  const knob = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(knob, {toValue: value ? 1 : 0, damping: 14, stiffness: 260, useNativeDriver: false}).start();
  }, [value, knob]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{checked: value}}
      accessibilityLabel={title}
      onPress={() => onChange(!value)}
      style={({pressed}) => [s.card, pressed && s.pressed]}>
      <View style={[s.icon, {backgroundColor: color + '26'}]}>
        <MaterialCommunityIcons name={icon} size={22} color={color} />
      </View>
      <View style={s.body}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.text}>{text}</Text>
      </View>
      <Animated.View
        style={[s.track, {backgroundColor: knob.interpolate({inputRange: [0, 1], outputRange: [s.off.color as string, '#22C55E']})}]}>
        <Animated.View style={[s.knob, {transform: [{translateX: knob.interpolate({inputRange: [0, 1], outputRange: [0, 20]})}]}]} />
      </Animated.View>
    </Pressable>
  );
}

function Tile({icon, color, title, text, onPress}: {icon: Icon; color: string; title: string; text: string; onPress: () => void}) {
  const s = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({pressed}) => [s.tile, pressed && s.pressed]}>
      <View style={[s.icon, {backgroundColor: color + '26'}]}>
        <MaterialCommunityIcons name={icon} size={22} color={color} />
      </View>
      <Text style={s.title}>{title}</Text>
      <Text style={s.text}>{text}</Text>
    </Pressable>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    lead: {color: t.muted, fontSize: 14, marginBottom: 10},
    card: {flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderRadius: 18, padding: 14, marginBottom: 10},
    pressed: {transform: [{scale: 0.97}], opacity: 0.9},
    icon: {width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
    body: {flex: 1},
    title: {color: t.text, fontSize: 15, fontWeight: '800'},
    text: {color: t.muted, fontSize: 12.5, marginTop: 2},
    track: {width: 46, height: 26, borderRadius: 13, padding: 3},
    knob: {width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF'},
    off: {color: t.button},
    grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6},
    tile: {width: '48%', flexGrow: 1, backgroundColor: t.card, borderRadius: 18, padding: 14, gap: 6},
    note: {color: t.muted, fontSize: 12.5, marginTop: 16, textAlign: 'center'},
  }),
);
