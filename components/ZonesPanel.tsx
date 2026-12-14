// V3 zone alerts: "Locurile mele" (Acasă, Birou…). While I share my location, the people who
// see me get "Ana a ajuns Acasă" / "Ana a plecat de la Birou".
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {Alert} from './ui/Dialog';
import {MaterialCommunityIcons} from '@expo/vector-icons';

import {Btn, Panel} from './Panel';
import {FEATURE, themed, useTheme} from './theme';
import {RADII, type Zone} from './map/zoneMath';

type Place = {latitude: number; longitude: number; name?: string};
const NAMES = ['Acasă', 'Birou', 'Școală', 'Sală'];

export function ZonesPanel({
  zones,
  enabled,
  here,
  destination,
  sharing,
  close,
  add,
  remove,
  setEnabled,
}: {
  zones: Zone[];
  enabled: boolean;
  /** Where I am now (null while the GPS has no fix). */
  here: Place | null;
  /** The place selected on the map, if any. */
  destination: Place | null;
  sharing: boolean;
  close: () => void;
  add: (name: string, latitude: number, longitude: number, radius: number) => Promise<string | null>;
  remove: (id: string) => void;
  setEnabled: (on: boolean) => void;
}) {
  const s = useStyles();
  const t = useTheme();
  const [name, setName] = useState('');
  const [radius, setRadius] = useState(RADII[1]);
  const [from, setFrom] = useState<'here' | 'destination'>(destination ? 'destination' : 'here');
  const point = from === 'destination' ? destination : here;

  const save = async () => {
    if (!point) {
      Alert.alert('Locurile mele', from === 'here' ? 'Încă nu știu unde ești. Așteaptă semnalul GPS.' : 'Alege întâi un loc pe hartă.');
      return;
    }
    const error = await add(name, point.latitude, point.longitude, radius).catch(() => 'Locul nu a putut fi salvat.');
    if (error) Alert.alert('Locurile mele', error);
    else setName('');
  };

  return (
    <Panel title="Locurile mele" close={close} color={FEATURE.home}>
      <Text style={s.lead}>
        Cât îți partajezi locația, cei care te văd pe hartă primesc o notificare când ajungi sau pleci dintr-un loc de aici.
      </Text>

      <Pressable
        accessibilityRole="switch"
        accessibilityState={{checked: enabled}}
        onPress={() => setEnabled(!enabled)}
        style={[s.switchRow, enabled && {borderColor: FEATURE.home}]}>
        <MaterialCommunityIcons name={enabled ? 'bell-ring' : 'bell-off'} size={22} color={enabled ? FEATURE.home : t.muted} />
        <Text style={s.switchText}>{enabled ? 'Alerta de zonă e pornită' : 'Alerta de zonă e oprită'}</Text>
        <Text style={[s.switchState, {color: enabled ? FEATURE.home : t.muted}]}>{enabled ? 'Oprește' : 'Pornește'}</Text>
      </Pressable>

      {zones.length === 0 ? (
        <Text style={s.empty}>Nu ai încă locuri. Adaugă primul mai jos.</Text>
      ) : (
        zones.map(zone => (
          <View key={zone.id} style={s.zone}>
            <View style={s.zoneIcon}>
              <MaterialCommunityIcons name="map-marker-radius" size={22} color={FEATURE.home} />
            </View>
            <View style={s.zoneBody}>
              <Text style={s.zoneName}>{zone.name}</Text>
              <Text style={s.zoneMeta}>rază {zone.radius} m</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Șterge ' + zone.name}
              hitSlop={10}
              onPress={() =>
                Alert.alert('Ștergi locul?', zone.name, [
                  {text: 'Anulează', style: 'cancel'},
                  {text: 'Șterge', style: 'destructive', onPress: () => remove(zone.id)},
                ])
              }>
              <MaterialCommunityIcons name="trash-can-outline" size={22} color={t.muted} />
            </Pressable>
          </View>
        ))
      )}

      <Text style={s.heading}>Adaugă un loc</Text>
      <View style={s.row}>
        {NAMES.filter(n => !zones.some(z => z.name.toLowerCase() === n.toLowerCase())).map(n => (
          <Btn key={n} label={n} color={name === n ? FEATURE.home : undefined} press={() => setName(n)} />
        ))}
      </View>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Nume (ex. Acasă)"
        placeholderTextColor={t.muted}
        maxLength={40}
        style={s.input}
        accessibilityLabel="Numele locului"
      />
      <Text style={s.label}>Unde</Text>
      <View style={s.row}>
        <Btn label="Unde sunt acum" color={from === 'here' ? FEATURE.home : undefined} press={() => setFrom('here')} />
        <Btn
          label={destination ? 'Locul ales pe hartă' : 'Niciun loc ales'}
          color={from === 'destination' ? FEATURE.home : undefined}
          disabled={!destination}
          press={() => setFrom('destination')}
        />
      </View>
      {from === 'destination' && destination?.name ? <Text style={s.small}>{destination.name}</Text> : null}
      <Text style={s.label}>Rază</Text>
      <View style={s.row}>
        {RADII.map(r => (
          <Btn key={r} label={`${r} m`} color={radius === r ? FEATURE.home : undefined} press={() => setRadius(r)} />
        ))}
      </View>
      <Btn label="Salvează locul" primary color={FEATURE.home} disabled={!name.trim()} press={save} />

      <Text style={s.note}>
        {sharing
          ? 'Partajezi acum: schimbările se aplică imediat.'
          : 'Alertele merg doar cât îți partajezi locația (Prieteni → Locație live). Locurile rămân pe telefon.'}
      </Text>
    </Panel>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    lead: {color: t.soft, fontSize: 14, lineHeight: 20, marginBottom: 12},
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: t.card,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: 'transparent',
      padding: 14,
      marginBottom: 12,
    },
    switchText: {flex: 1, color: t.text, fontSize: 15, fontWeight: '800'},
    switchState: {fontSize: 14, fontWeight: '800'},
    empty: {color: t.muted, fontSize: 14, marginVertical: 6},
    zone: {flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderRadius: 16, padding: 12, marginBottom: 8},
    zoneIcon: {width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: FEATURE.home + '26'},
    zoneBody: {flex: 1},
    zoneName: {color: t.text, fontSize: 16, fontWeight: '800'},
    zoneMeta: {color: t.muted, fontSize: 12.5, marginTop: 2},
    heading: {color: t.text, fontSize: 16, fontWeight: '800', marginTop: 16, marginBottom: 8},
    row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    input: {backgroundColor: t.field, color: t.text, padding: 14, fontSize: 16, borderRadius: 12, marginVertical: 10},
    label: {color: t.muted, fontSize: 13, fontWeight: '700', marginTop: 8, marginBottom: 6},
    small: {color: t.muted, fontSize: 13, marginTop: 4},
    note: {color: t.muted, fontSize: 12.5, marginVertical: 16, textAlign: 'center'},
  }),
);
