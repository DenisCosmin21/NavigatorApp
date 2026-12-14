// V3: SOS. One button: friends see my location live (marked SOS) and the SMS app
// opens with a help message and a map link for my emergency contacts. The user
// still presses Send in the SMS app: nothing is sent without them.
import React, {useEffect, useState} from 'react';
import {Linking, Text, TextInput, TouchableOpacity, View, StyleSheet} from 'react-native';
import {Alert} from '../ui/Dialog';

import {Btn, Panel, ui} from '../Panel';
import {FEATURE} from '../theme';
import type {useLiveSharing} from '../map/useLiveSharing';
import {requestLiveShareNotificationPermission} from '../../services/liveShareService';
import {
  addSosContactToList,
  loadSosContacts,
  MAX_SOS_CONTACTS,
  saveSosContacts,
} from '../../services/preferencesService';
import {sosMessage} from './sos';

type Live = ReturnType<typeof useLiveSharing>;
const MAX_CONTACTS = MAX_SOS_CONTACTS;
const SOS_SHARE_MS = 60 * 60 * 1000;

/** SOS: friends see me live (marked SOS, and get a notification); the SMS app opens for my contacts. */
export async function startSos(
  live: Live,
  location: {latitude: number; longitude: number} | null,
  options: {smsWithoutContacts?: boolean} = {},
) {
  let sharing = false;
  if (live.canShare) {
    try {
      await requestLiveShareNotificationPermission();
      await live.start(SOS_SHARE_MS, {audience: {kind: 'friends'}, sos: true});
      sharing = true;
    } catch {}
  }
  const contacts = await loadSosContacts();
  if (!contacts.length && !options.smsWithoutContacts) {
    return;
  }
  const body = encodeURIComponent(sosMessage(location, sharing));
  // The SMS app opens with the message filled in; the user presses Send.
  Linking.openURL(`sms:${contacts.join(';')}?body=${body}`).catch(() =>
    Alert.alert('SOS', 'Nu am putut deschide aplicația de SMS.'),
  );
}

export function SosPanel({
  live,
  location,
  close,
  crash,
}: {
  live: Live;
  location: {latitude: number; longitude: number} | null;
  close: () => void;
  crash: {enabled: boolean; setEnabled: (on: boolean) => void; test: () => void};
}) {
  const [contacts, setContacts] = useState<string[]>([]);
  const [phone, setPhone] = useState('');

  useEffect(() => {
    let active = true;
    loadSosContacts()
      .then(list => {
        if (active) {
          setContacts(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const save = (next: string[]) => {
    setContacts(next);
    saveSosContacts(next);
  };

  const add = () => {
    const result = addSosContactToList(contacts, phone);
    if (result.error) {
      Alert.alert('Contact SOS', result.error);
      return;
    }
    if (result.contacts !== contacts) {
      save(result.contacts);
    }
    setPhone('');
  };

  const send = () => startSos(live, location, {smsWithoutContacts: true});

  return (
    <Panel title="SOS" close={close} color={FEATURE.sos}>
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

      <Text style={ui.head}>Detectare accident</Text>
      <Text style={ui.text}>
        La un impact puternic în mers, telefonul vibrează și întreabă „Ești bine?”. Fără răspuns în 30 de secunde, pornește SOS singur.
      </Text>
      <Btn
        label={crash.enabled ? 'Pornită · apasă ca să o oprești' : 'Oprită · apasă ca să o pornești'}
        primary={crash.enabled}
        press={() => crash.setEnabled(!crash.enabled)}
      />
      <Btn label="Testează (simulează un impact)" press={crash.test} />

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
