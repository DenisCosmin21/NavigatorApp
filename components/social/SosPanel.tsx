// V3: SOS. One button: friends see my location live (marked SOS) and the SMS app
// opens with a help message and a map link for my emergency contacts. The user
// still presses Send in the SMS app: nothing is sent without them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {useEffect, useState} from 'react';
import {Alert, Linking, Text, TextInput, TouchableOpacity, View, StyleSheet} from 'react-native';

import {Btn, Panel, ui} from '../Panel';
import {askNotificationPermission} from './LivePanel';
import type {useLiveSharing} from '../map/useLiveSharing';
import {cleanPhone, sosMessage} from './sos';

type Live = ReturnType<typeof useLiveSharing>;
const CONTACTS_KEY = '@navigator_sos_contacts';
const MAX_CONTACTS = 5;
const SOS_SHARE_MS = 60 * 60 * 1000;

export function SosPanel({
  live,
  location,
  close,
}: {
  live: Live;
  location: {latitude: number; longitude: number} | null;
  close: () => void;
}) {
  const [contacts, setContacts] = useState<string[]>([]);
  const [phone, setPhone] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(CONTACTS_KEY)
      .then(value => {
        const list = JSON.parse(value ?? '[]');
        if (Array.isArray(list)) setContacts(list.filter(item => typeof item === 'string'));
      })
      .catch(() => {});
  }, []);

  const save = (next: string[]) => {
    setContacts(next);
    AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(next)).catch(() => {});
  };

  const add = () => {
    const value = cleanPhone(phone);
    if (!value) {
      Alert.alert('Contact SOS', 'Scrie un număr de telefon, de exemplu +40712345678.');
      return;
    }
    if (!contacts.includes(value)) save([...contacts, value].slice(0, MAX_CONTACTS));
    setPhone('');
  };

  const send = async () => {
    let sharing = false;
    if (live.canShare) {
      try {
        await askNotificationPermission();
        await live.start(SOS_SHARE_MS, {audience: {kind: 'friends'}, sos: true});
        sharing = true;
      } catch {}
    }
    const body = encodeURIComponent(sosMessage(location, sharing));
    // The SMS app opens with the message filled in; the user presses Send.
    Linking.openURL(`sms:${contacts.join(';')}?body=${body}`).catch(() =>
      Alert.alert('SOS', 'Nu am putut deschide aplicația de SMS.'),
    );
  };

  return (
    <Panel title="SOS" close={close}>
      {live.sos ? (
        <View style={[ui.card, styles.activeCard]}>
          <Text style={ui.head}>SOS activ</Text>
          <Text style={ui.text}>Prietenii îți văd locația live, marcată SOS.</Text>
          <Btn label="Oprește SOS" press={() => { live.stop(); close(); }} />
        </View>
      ) : null}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Trimite SOS"
        onPress={send}
        style={styles.sosButton}>
        <Text style={styles.sosText}>Trimite SOS</Text>
      </TouchableOpacity>
      <Text style={ui.text}>
        {live.canShare
          ? 'Prietenii îți văd locația live o oră, marcată SOS, și se deschide aplicația de SMS cu un mesaj și locația ta pentru contactele de mai jos. Tu apeși Trimite.'
          : 'Se deschide aplicația de SMS cu un mesaj și locația ta pentru contactele de mai jos. Tu apeși Trimite. (Conectează-te și alege un username ca prietenii să te vadă și live.)'}
      </Text>
      {!location && <Text style={ui.text}>Locația nu este încă disponibilă: mesajul pleacă fără link.</Text>}
      <Text style={ui.text}>În caz de pericol imediat, sună la 112.</Text>
      <Btn label="Sună la 112" press={() => Linking.openURL('tel:112').catch(() => {})} />

      <Text style={ui.head}>Contacte de urgență</Text>
      {contacts.map(item => (
        <View key={item} style={[ui.card, styles.contactRow]}>
          <Text style={[ui.text, styles.contactText]}>{item}</Text>
          <Btn label="Șterge" press={() => save(contacts.filter(c => c !== item))} />
        </View>
      ))}
      {contacts.length < MAX_CONTACTS ? (
        <>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="Număr de telefon"
            placeholderTextColor="#7F93B5"
            keyboardType="phone-pad"
            style={ui.input}
            accessibilityLabel="Număr de telefon pentru SOS"
          />
          <Btn label="Adaugă contact" press={add} />
        </>
      ) : (
        <Text style={ui.text}>Ai atins numărul maxim de {MAX_CONTACTS} contacte.</Text>
      )}
      <Text style={ui.text}>Contactele rămân doar pe telefon.</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  sosButton: {
    backgroundColor: '#D7263D',
    borderRadius: 22,
    paddingVertical: 26,
    alignItems: 'center',
    marginVertical: 10,
  },
  sosText: {color: 'white', fontSize: 26, fontWeight: '900', letterSpacing: 1},
  activeCard: {borderWidth: 2, borderColor: '#D7263D'},
  contactRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  contactText: {flex: 1},
});
