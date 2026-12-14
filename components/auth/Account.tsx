import React, {useEffect, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import type {AuthUserDto, DestinationHistoryItemDto} from '../../dtos';
import {
  forgetDestination,
  getRecentDestinations,
  isDestinationHistoryEnabled,
  setDestinationHistoryEnabled,
  signOutUser,
} from '../../services/authService';
import type {Destination} from '../search/DestinationSearch';
import {Friends} from '../social/Friends';
import {themed} from '../theme';
import {Alert} from '../ui/Dialog';

export function Account({
  user,
  onBack,
  onSelectDestination,
}: {
  user: AuthUserDto;
  onBack: () => void;
  onSelectDestination?: (destination: Destination) => void;
}) {
  const s = useStyles();
  const [enabled, setEnabled] = useState(false);
  const [items, setItems] = useState<DestinationHistoryItemDto[]>([]);
  const [status, setStatus] = useState('Se încarcă…');
  const uid = user.uid;

  useEffect(() => {
    let active = true;
    isDestinationHistoryEnabled(uid)
      .then(value => {
        if (active) {
          setEnabled(value);
        }
      })
      .catch(() => Alert.alert('Istoric', 'Setarea nu poate fi citită.'));

    getRecentDestinations(uid)
      .then(data => {
        if (active) {
          setItems(data);
          setStatus('Nu ai destinații salvate.');
        }
      })
      .catch(() => {
        if (active) {
          setStatus('Nu am putut încărca istoricul.');
        }
      });

    return () => {
      active = false;
    };
  }, [uid]);

  return (
    <SafeAreaView style={s.page}>
      <ScrollView contentContainerStyle={s.body}>
        <TouchableOpacity onPress={onBack}>
          <Text style={s.link}>‹ Înapoi la hartă</Text>
        </TouchableOpacity>
        <Text style={s.title}>{user.displayName || 'Contul meu'}</Text>
        <Text style={s.note}>{user.email}</Text>
        <View style={s.row}>
          <Text style={s.label}>Salvează destinațiile</Text>
          <Switch
            accessibilityLabel="Salvează destinațiile"
            value={enabled}
            onValueChange={value => {
              setDestinationHistoryEnabled(uid, value)
                .then(() => setEnabled(value))
                .catch(() =>
                  Alert.alert('Istoric', 'Setarea nu a fost salvată.'),
                );
            }}
          />
        </View>
        <Text style={s.note}>
          Când pornești navigarea de pe acest dispozitiv, salvăm în cont
          destinația și ora. Nu salvăm punctul de plecare sau traseul parcurs.
          Dezactivarea păstrează istoricul existent.
        </Text>
        <Text style={s.heading}>Ultimele 20 de destinații</Text>
        {!!items.length && (
          <Text style={s.note}>
            Atinge o destinație ca să o deschizi pe hartă.
          </Text>
        )}
        {!items.length && <Text style={s.note}>{status}</Text>}
        {items.map(item => (
          <View key={item.id} style={s.row}>
            <TouchableOpacity
              style={s.itemButton}
              accessibilityRole="button"
              accessibilityLabel={'Mergi la ' + item.name}
              onPress={() =>
                onSelectDestination?.({
                  id: 'history-' + item.id,
                  name: item.name,
                  latitude: item.latitude,
                  longitude: item.longitude,
                })
              }>
              <Text style={s.label}>{item.name}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                Alert.alert('Ștergi destinația?', item.name, [
                  {text: 'Anulează', style: 'cancel'},
                  {
                    text: 'Șterge',
                    style: 'destructive',
                    onPress: () =>
                      forgetDestination(uid, item.id)
                        .then(() =>
                          setItems(old => old.filter(x => x.id !== item.id)),
                        )
                        .catch(() =>
                          Alert.alert('Istoric', 'Ștergerea a eșuat.'),
                        ),
                  },
                ])
              }>
              <Text style={s.link}>Șterge</Text>
            </TouchableOpacity>
          </View>
        ))}
        <Friends uid={uid} defaultName={user.displayName || ''} />
        <TouchableOpacity
          style={s.button}
          onPress={() =>
            signOutUser()
              .then(onBack)
              .catch(() => Alert.alert('Cont', 'Deconectarea a eșuat.'))
          }>
          <Text style={s.logout}>Deconectează-te</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    page: {flex: 1, backgroundColor: t.bg},
    body: {padding: 24, paddingBottom: 60},
    title: {fontSize: 30, fontWeight: '800', color: t.text, marginTop: 36},
    heading: {
      fontSize: 20,
      fontWeight: '700',
      color: t.text,
      marginTop: 30,
      marginBottom: 12,
    },
    link: {fontSize: 16, color: t.link, paddingVertical: 12, fontWeight: '700'},
    note: {color: t.soft, fontSize: 15, lineHeight: 22, marginVertical: 6},
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      borderBottomWidth: 1,
      borderColor: t.line,
      paddingVertical: 8,
    },
    itemButton: {flex: 1},
    label: {flex: 1, color: t.text, fontSize: 16, paddingRight: 12},
    button: {
      backgroundColor: '#146BE6',
      borderRadius: 15,
      padding: 17,
      marginTop: 36,
    },
    logout: {
      textAlign: 'center',
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 16,
    },
  }),
);
