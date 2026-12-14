// V2: username, friend requests and friends list, shown inside the Account screen.
import React, {useEffect, useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';
import {Alert} from '../ui/Dialog';

import {
  acceptFriendRequest,
  cancelFriendRequest,
  changeUsername,
  claimUsername,
  declineFriendRequest,
  getPerson,
  removeFriend,
  sendFriendRequest,
  watchFriends,
  watchRequests,
  watchSentRequests,
  type Person,
} from '../../services/socialService';
import {themed} from '../theme';

const REQUEST_MESSAGES: Record<string, string> = {
  sent: 'Cererea a fost trimisă.',
  accepted: 'Aveai deja o cerere de la acest utilizator: acum sunteți prieteni.',
  not_found: 'Nu există niciun utilizator cu acest username.',
  self: 'Acesta este username-ul tău.',
  already_friends: 'Sunteți deja prieteni.',
  error: 'Cererea nu a putut fi trimisă. Poate există deja una.',
};

export function Friends({uid, defaultName}: {uid: string; defaultName: string}) {
  const s = useStyles();
  const [me, setMe] = useState<Person | null | undefined>(undefined);
  const [usernameInput, setUsernameInput] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [friendInput, setFriendInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [requests, setRequests] = useState<Person[]>([]);
  const [friends, setFriends] = useState<Person[]>([]);
  const [sent, setSent] = useState<Person[]>([]);

  useEffect(() => {
    let active = true;
    getPerson(uid)
      .then(person => {
        if (active) setMe(person);
      })
      .catch(() => {
        if (active) setMe(null);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  useEffect(() => {
    if (!me) return;
    const stopRequests = watchRequests(uid, setRequests);
    const stopFriends = watchFriends(uid, setFriends);
    const stopSent = watchSentRequests(uid, setSent);
    return () => {
      stopRequests();
      stopFriends();
      stopSent();
    };
  }, [uid, me]);

  const claim = async () => {
    setBusy(true);
    setMessage('');
    const result = await claimUsername(uid, usernameInput, defaultName);
    if (result === 'ok') {
      setMe(await getPerson(uid));
    } else {
      setMessage(
        result === 'invalid'
          ? 'Folosește 3–20 caractere: litere mici, cifre sau „_”.'
          : 'Username-ul este deja folosit.',
      );
    }
    setBusy(false);
  };

  const rename = async () => {
    if (!me) return;
    setBusy(true);
    setMessage('');
    const result = await changeUsername(uid, me.username, usernameInput);
    if (result === 'ok') {
      setMe(await getPerson(uid));
      setRenaming(false);
      setUsernameInput('');
      setMessage('Username-ul a fost schimbat. Prietenii te văd deja cu noul nume.');
    } else if (result !== 'same') {
      setMessage(
        result === 'invalid'
          ? 'Folosește 3–20 caractere: litere mici, cifre sau „_”.'
          : 'Username-ul este deja folosit.',
      );
    } else {
      setRenaming(false);
    }
    setBusy(false);
  };

  const addFriend = async () => {
    setBusy(true);
    const result = await sendFriendRequest(uid, friendInput);
    setMessage(REQUEST_MESSAGES[result]);
    if (result === 'sent' || result === 'accepted') setFriendInput('');
    setBusy(false);
  };

  const guard = (action: Promise<unknown>, failure: string) =>
    action.catch(() => Alert.alert('Prieteni', failure));

  if (me === undefined) {
    return <ActivityIndicator color="#75C9FF" style={s.spinner} />;
  }

  if (me === null) {
    return (
      <View>
        <Text style={s.heading}>Prieteni</Text>
        <Text style={s.note}>
          Alege un username ca prietenii să te poată găsi. Îl poți schimba oricând din această secțiune.
        </Text>
        <TextInput
          style={s.input}
          placeholder="username"
          placeholderTextColor="#6F86A6"
          autoCapitalize="none"
          autoCorrect={false}
          value={usernameInput}
          onChangeText={setUsernameInput}
        />
        <TouchableOpacity style={s.primary} disabled={busy} onPress={claim}>
          <Text style={s.primaryText}>{busy ? 'Se salvează…' : 'Salvează username-ul'}</Text>
        </TouchableOpacity>
        {!!message && <Text style={s.message}>{message}</Text>}
      </View>
    );
  }

  return (
    <View>
      <Text style={s.heading}>Prieteni</Text>
      <View style={s.nameRow}>
        <Text style={s.note}>Username-ul tău: @{me.username}</Text>
        <TouchableOpacity
          onPress={() => {
            setRenaming(value => !value);
            setUsernameInput('');
            setMessage('');
          }}>
          <Text style={s.muted}>{renaming ? 'Renunță' : 'Schimbă'}</Text>
        </TouchableOpacity>
      </View>
      {renaming && (
        <View style={s.addRow}>
          <TextInput
            style={[s.input, s.addInput]}
            placeholder="username nou"
            placeholderTextColor="#6F86A6"
            autoCapitalize="none"
            autoCorrect={false}
            value={usernameInput}
            onChangeText={setUsernameInput}
          />
          <TouchableOpacity style={s.addButton} disabled={busy || !usernameInput.trim()} onPress={rename}>
            <Text style={s.primaryText}>Salvează</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={s.addRow}>
        <TextInput
          style={[s.input, s.addInput]}
          placeholder="Adaugă după username"
          placeholderTextColor="#6F86A6"
          autoCapitalize="none"
          autoCorrect={false}
          value={friendInput}
          onChangeText={setFriendInput}
        />
        <TouchableOpacity style={s.addButton} disabled={busy || !friendInput.trim()} onPress={addFriend}>
          <Text style={s.primaryText}>Adaugă</Text>
        </TouchableOpacity>
      </View>
      {!!message && <Text style={s.message}>{message}</Text>}

      {!!requests.length && <Text style={s.subheading}>Cereri primite</Text>}
      {requests.map(person => (
        <View key={person.uid} style={s.row}>
          <Text style={s.label}>
            {person.displayName} <Text style={s.handle}>@{person.username}</Text>
          </Text>
          <TouchableOpacity onPress={() => guard(acceptFriendRequest(uid, person.uid), 'Acceptarea a eșuat.')}>
            <Text style={s.link}>Acceptă</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => guard(declineFriendRequest(uid, person.uid), 'Refuzul a eșuat.')}>
            <Text style={s.muted}>Refuză</Text>
          </TouchableOpacity>
        </View>
      ))}

      {!!sent.length && <Text style={s.subheading}>Cereri trimise</Text>}
      {sent.map(person => (
        <View key={person.uid} style={s.row}>
          <Text style={s.label}>
            {person.displayName} <Text style={s.handle}>@{person.username}</Text>
          </Text>
          <Text style={s.pending}>În așteptare</Text>
          <TouchableOpacity onPress={() => guard(cancelFriendRequest(uid, person.uid), 'Anularea a eșuat.')}>
            <Text style={s.muted}>Anulează</Text>
          </TouchableOpacity>
        </View>
      ))}

      <Text style={s.subheading}>Prietenii mei</Text>
      {!friends.length && <Text style={s.note}>Nu ai încă prieteni adăugați.</Text>}
      {friends.map(person => (
        <View key={person.uid} style={s.row}>
          <Text style={s.label}>
            {person.displayName} <Text style={s.handle}>@{person.username}</Text>
          </Text>
          <TouchableOpacity
            onPress={() =>
              Alert.alert('Ștergi prietenul?', '@' + person.username, [
                {text: 'Anulează', style: 'cancel'},
                {
                  text: 'Șterge',
                  style: 'destructive',
                  onPress: () => guard(removeFriend(uid, person.uid), 'Ștergerea a eșuat.'),
                },
              ])
            }>
            <Text style={s.muted}>Șterge</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
  spinner: {marginTop: 30},
  heading: {fontSize: 20, fontWeight: '700', color: t.text, marginTop: 30, marginBottom: 12},
  subheading: {fontSize: 16, fontWeight: '700', color: t.text, marginTop: 20},
  note: {color: t.soft, fontSize: 15, lineHeight: 22, marginVertical: 6},
  message: {color: '#FFD27A', fontSize: 14, marginTop: 8},
  input: {
    backgroundColor: t.card,
    borderRadius: 12,
    color: t.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 8,
  },
  addRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  addInput: {flex: 1},
  addButton: {backgroundColor: '#146BE6', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 13, marginTop: 8},
  primary: {backgroundColor: '#146BE6', borderRadius: 15, padding: 15, marginTop: 12},
  primaryText: {textAlign: 'center', color: '#FFFFFF', fontWeight: '700', fontSize: 15},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    borderBottomWidth: 1,
    borderColor: t.line,
    paddingVertical: 8,
    gap: 14,
  },
  label: {flex: 1, color: t.text, fontSize: 16},
  handle: {color: t.muted, fontSize: 14},
  link: {fontSize: 15, color: t.link, fontWeight: '700'},
  muted: {fontSize: 15, color: t.muted, fontWeight: '600'},
  pending: {fontSize: 13, color: '#FFD27A'},
  nameRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
}),
);
