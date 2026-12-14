// V3: "Locație live" panel - share with all friends or with a group, and manage groups.
import React, {useState} from 'react';
import {PermissionsAndroid, Platform, Share, Text, TextInput, View} from 'react-native';
import {Alert} from '../ui/Dialog';

import {Btn, Panel, ui} from '../Panel';
import {FEATURE} from '../theme';
import {routePoints} from '../map/routePoints';
import type {Audience, ShareOptions, useLiveSharing} from '../map/useLiveSharing';
import type {RouteData} from '../../services/directionsService';
import {createGroup, deleteGroup, GROUP_NAME_MAX, leaveGroup, type Group} from '../../services/groups';
import {MAX_SHARE_DURATION_MS} from '../../services/social';
import {auth} from '../../services/firebase';

type Live = ReturnType<typeof useLiveSharing>;
type Place = {latitude: number; longitude: number; name: string};

export function clock(ms: number) {
  const d = new Date(ms);
  return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
}

export async function askNotificationPermission() {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    // The ongoing "sharing" notification (with its Stop button) needs this.
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
}

function audienceLabel(audience: Audience) {
  return audience.kind === 'group' ? `grupul „${audience.groupName}”` : 'toți prietenii';
}

export function LivePanel({
  uid,
  live,
  destination,
  route,
  close,
}: {
  uid: string | undefined;
  live: Live;
  destination: Place | null;
  route: RouteData | null;
  close: () => void;
}) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const begin = async (durationMs: number, audience: Audience, onTheWay = false) => {
    try {
      await askNotificationPermission();
      const target = onTheWay && destination ? destination : undefined;
      const options: ShareOptions = {
        audience,
        target,
        route: target ? routePoints(route, target) : null,
        routeData: route,
      };
      await live.start(durationMs, options);
      close();
    } catch (error) {
      Alert.alert('Locație live', (error as Error)?.message || 'Nu am putut porni partajarea.');
    }
  };

  const sendLink = async () => {
    try {
      const url = await live.addLink(auth.currentUser?.displayName || 'Un prieten');
      const where = live.arriveAt ? ` și când ajung la ${live.arriveAt.name}` : '';
      await Share.share({message: `Vezi unde sunt${where}: ${url}\nLinkul merge cât timp partajez.`});
    } catch (error) {
      Alert.alert('Link de urmărire', (error as Error)?.message || 'Nu am putut crea linkul.');
    }
  };

  const shareRow = (audience: Audience) => (
    <View style={ui.wrap}>
      <Btn label="15 min" press={() => begin(15 * 60000, audience)} />
      <Btn label="1 oră" press={() => begin(60 * 60000, audience)} />
      <Btn label="4 ore" press={() => begin(MAX_SHARE_DURATION_MS, audience)} />
      {destination && (
        <Btn
          primary
          label={`Sunt pe drum spre ${destination.name}`}
          press={() => begin(MAX_SHARE_DURATION_MS, audience, true)}
        />
      )}
    </View>
  );

  const create = async () => {
    if (!uid) return;
    setBusy(true);
    try {
      await createGroup(uid, name, picked);
      setName('');
      setPicked([]);
    } catch (error) {
      Alert.alert('Grup nou', (error as Error)?.message || 'Nu am putut crea grupul.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (group: Group) => {
    const mine = group.owner === uid;
    Alert.alert(
      mine ? 'Ștergi grupul?' : 'Părăsești grupul?',
      mine ? `„${group.name}” dispare pentru toți membrii.` : `Nu mai vezi membrii din „${group.name}”.`,
      [
        {text: 'Nu', style: 'cancel'},
        {
          text: mine ? 'Șterge' : 'Părăsește',
          style: 'destructive',
          onPress: () => {
            if (live.audience.kind === 'group' && live.audience.groupId === group.id) live.stop();
            (mine ? deleteGroup(group) : leaveGroup(uid as string, group.id)).catch(() =>
              Alert.alert('Grupuri', 'Nu am putut salva schimbarea. Verifică conexiunea.'),
            );
          },
        },
      ],
    );
  };

  if (!live.canShare) {
    return (
      <Panel title="Locație live" close={close} color={FEATURE.friends}>
        <Text style={ui.text}>
          {uid
            ? 'Alege întâi un username în Cont → Prieteni.'
            : 'Conectează-te ca să partajezi locația cu prietenii.'}
        </Text>
      </Panel>
    );
  }

  const minutes = Math.max(1, Math.round(((live.until ?? 0) - Date.now()) / 60000));
  return (
    <Panel title="Locație live" close={close} color={FEATURE.friends}>
      {live.sharing ? (
        <View style={ui.card}>
          <Text style={ui.head}>
            {live.sos ? 'SOS activ' : 'Partajezi cu ' + audienceLabel(live.audience)}
          </Text>
          <Text style={ui.text}>
            {live.arriveAt
              ? `Pe drum spre ${live.arriveAt.name}${live.eta ? ` · ajungi ~${clock(live.eta)}` : ''}. Se oprește singur când ajungi (cel mult încă ${minutes} min).`
              : `Încă ${minutes} min.`}
          </Text>
          <Btn
            primary
            label={live.link ? 'Trimite din nou linkul' : 'Trimite link de urmărire'}
            press={sendLink}
          />
          <Text style={ui.text}>
            {live.link
              ? 'Oricine are linkul te vede pe o pagină web până oprești partajarea.'
              : 'Pentru cine nu are aplicația: un link către o pagină web cu locația ta (și ora sosirii), valabil cât partajezi.'}
          </Text>
          <Btn label="Oprește partajarea" press={() => { live.stop(); close(); }} />
        </View>
      ) : (
        <Text style={ui.text}>
          {live.background
            ? 'Partajarea merge și cu aplicația închisă; o notificare îți arată că partajezi.'
            : 'Partajarea merge cât aplicația este deschisă.'}
          {destination ? ' „Sunt pe drum” arată unde mergi și când ajungi, și se oprește singur la sosire.' : ''}
        </Text>
      )}

      <Text style={ui.head}>Cu toți prietenii</Text>
      {live.friends.length ? shareRow({kind: 'friends'}) : (
        <Text style={ui.text}>Adaugă prieteni din Cont → Prieteni.</Text>
      )}

      <Text style={ui.head}>Grupuri</Text>
      <Text style={ui.text}>
        O ieșire cu mai mulți prieteni: membrii grupului se văd între ei pe hartă cât partajează cu grupul.
      </Text>
      {live.groups.map(group => (
        <View key={group.id} style={ui.card}>
          <Text style={ui.head}>{group.name}</Text>
          <Text style={ui.text}>
            {[...group.members]
              .sort((x, y) => Number(y.uid === uid) - Number(x.uid === uid))
              .map(m => (m.uid === uid ? 'tu' : '@' + m.username) + (m.uid === group.owner ? ' (admin)' : ''))
              .join(', ')}
          </Text>
          {shareRow({kind: 'group', groupId: group.id, groupName: group.name})}
          <Btn
            label={group.owner === uid ? 'Șterge grupul' : 'Părăsește grupul'}
            press={() => remove(group)}
          />
        </View>
      ))}

      <View style={ui.card}>
        <Text style={ui.head}>Grup nou</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nume, ex. Ieșire sâmbătă"
          placeholderTextColor="#7F93B5"
          maxLength={GROUP_NAME_MAX}
          style={ui.input}
          accessibilityLabel="Numele grupului"
        />
        {live.friends.length ? (
          <View style={ui.wrap}>
            {live.friends.map(friend => {
              const on = picked.includes(friend.uid);
              return (
                <Btn
                  key={friend.uid}
                  primary={on}
                  label={(on ? '✓ ' : '') + '@' + friend.username}
                  press={() =>
                    setPicked(list => (on ? list.filter(u => u !== friend.uid) : [...list, friend.uid]))
                  }
                />
              );
            })}
          </View>
        ) : (
          <Text style={ui.text}>Ai nevoie de prieteni ca să faci un grup.</Text>
        )}
        <Btn
          primary
          label="Creează grupul"
          disabled={busy || !name.trim() || !picked.length}
          press={create}
        />
      </View>
    </Panel>
  );
}
