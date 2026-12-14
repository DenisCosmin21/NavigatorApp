// V3: first-run introduction (4 pages, shown once; "Sari peste" skips it).
import React, {useEffect, useRef, useState} from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {Alert} from './ui/Dialog';
import {SafeAreaView} from 'react-native-safe-area-context';

import {
  markOnboardingDone,
  pinHomeScreenWidget,
  shouldShowOnboarding,
} from '../services/preferencesService';

async function addWidget() {
  const result = await pinHomeScreenWidget();
  if (result === 'added') {
    Alert.alert('Widget', 'Widgetul e deja pe ecranul telefonului.');
  } else if (result !== 'asked') {
    Alert.alert(
      'Adaugă widgetul',
      'Ține apăsat pe ecranul telefonului → Widgeturi → Navigator.',
    );
  }
}

const PAGES = [
  {
    icon: '🧭',
    color: '#146BE6',
    title: 'Navighează simplu',
    text: 'Caută orice loc, vezi traseul și ora sosirii. Salvează favorite, marchează unde ai parcat și pune o alarmă care te anunță când ajungi.',
  },
  {
    icon: '👥',
    color: '#7B5CFF',
    title: 'Prietenii pe aceeași hartă',
    text: 'Adaugă prieteni după username și arată-le locația live, chiar și cu aplicația închisă. Fă grupuri pentru ieșiri și trimite un link de urmărire oricui.',
  },
  {
    icon: '🆘',
    color: '#D7263D',
    title: 'Ajutor când contează',
    text: 'Un buton SOS anunță prietenii și pregătește SMS-ul pentru contactele de urgență. Dacă telefonul simte un impact puternic în mers, te întreabă dacă ești bine și cere ajutor singur.',
  },
  {
    icon: '🏠',
    color: '#1FA971',
    widget: true,
    title: 'Totul la o atingere',
    text: 'Pune widgetul Navigator pe ecranul telefonului: mașina ta, Acasă și locurile preferate, deschise direct pe hartă. Primești notificări când cineva te caută.',
  },
];

export function useOnboarding() {
  const [show, setShow] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    shouldShowOnboarding()
      .then(shouldShow => {
        if (active) {
          setShow(shouldShow);
        }
      })
      .catch(() => {
        if (active) {
          setShow(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const finish = () => {
    setShow(false);
    markOnboardingDone();
  };
  const replay = () => setShow(true);
  return {show, finish, replay};
}

export function Onboarding({onDone}: {onDone: () => void}) {
  const {width} = useWindowDimensions();
  const [page, setPage] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const last = page === PAGES.length - 1;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  const next = () => {
    if (last) return onDone();
    scroller.current?.scrollTo({x: width * (page + 1), animated: true});
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        {!last && (
          <TouchableOpacity accessibilityRole="button" onPress={onDone}>
            <Text style={styles.skip}>Sari peste</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}>
        {PAGES.map(item => (
          <View key={item.title} style={[styles.page, {width}]}>
            <View style={[styles.badge, {backgroundColor: item.color}]}>
              <Text style={styles.icon}>{item.icon}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.text}>{item.text}</Text>
            {item.widget ? (
              <TouchableOpacity accessibilityRole="button" onPress={addWidget} style={[styles.widgetButton, {borderColor: item.color}]}>
                <Text style={[styles.widgetText, {color: item.color}]}>Adaugă widgetul</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {PAGES.map((item, index) => (
          <View key={item.title} style={[styles.dot, index === page && [styles.dotActive, {backgroundColor: PAGES[page].color}]]} />
        ))}
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={next}
        style={[styles.button, {backgroundColor: PAGES[page].color}]}>
        <Text style={styles.buttonText}>{last ? 'Începe' : 'Continuă'}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#07142E'},
  top: {height: 52, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 22},
  skip: {color: '#78CBFF', fontSize: 16, fontWeight: '700', padding: 8},
  page: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34},
  badge: {
    width: 132,
    height: 132,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 40,
    elevation: 12,
  },
  icon: {fontSize: 62},
  title: {color: 'white', fontSize: 28, fontWeight: '900', textAlign: 'center', marginBottom: 16},
  text: {color: '#BECEE6', fontSize: 17, lineHeight: 26, textAlign: 'center'},
  dots: {flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 24},
  dot: {width: 9, height: 9, borderRadius: 5, backgroundColor: '#2A4470'},
  dotActive: {width: 26},
  button: {marginHorizontal: 24, marginBottom: 28, borderRadius: 18, paddingVertical: 17, alignItems: 'center'},
  buttonText: {color: 'white', fontSize: 18, fontWeight: '800'},
  widgetButton: {marginTop: 26, borderWidth: 2, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 22},
  widgetText: {fontSize: 16, fontWeight: '800'},
});
