import React, {useCallback, useEffect, useState} from 'react';
import {Linking, Text, TextInput, View} from 'react-native';

import type {
  ArrivalAlarmDto,
  ArrivalServiceStatusDto,
  RouteDataDto,
} from '../dtos';
import {
  armArrivalAlarm,
  cancelArrivalAlarm,
  fetchActiveAlarm,
  fetchArrivalStatus,
  isAlarmsSupported,
  isValidAlarmRadiusKm,
  parseAlarmRadiusInput,
  persistArrivalAlarms,
} from '../services/alarmsService';
import {Btn, Panel, ui} from './Panel';
import type {Destination} from './search/DestinationSearch';
import {FEATURE} from './theme';
import {Alert} from './ui/Dialog';

export type Alarm = ArrivalAlarmDto;

export function useAlarm(): ArrivalAlarmDto | null {
  const [active, setActive] = useState<ArrivalAlarmDto | null>(null);

  useEffect(() => {
    if (!isAlarmsSupported()) {
      return;
    }
    let mounted = true;
    const tick = async () => {
      const next = await fetchActiveAlarm();
      if (mounted) {
        setActive(next);
      }
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  return active;
}

export function Alarms({
  destination,
  route,
  close,
  preview,
}: {
  destination: Destination | null;
  route: RouteDataDto | null;
  close: () => void;
  preview: (a: Alarm) => void;
}) {
  const [saved, setSaved] = useState<Alarm[]>([]);
  const [radius, setRadius] = useState('5');
  const [status, setStatus] = useState<ArrivalServiceStatusDto | null>(null);
  const [ready, setReady] = useState(false);

  const reload = useCallback(async () => {
    const next = await fetchArrivalStatus();
    if (!next) {
      setReady(false);
      return;
    }
    setSaved(next.saved);
    setStatus(next);
    setReady(true);
  }, []);

  useEffect(() => {
    const poll = () => reload().catch(() => setReady(false));
    poll();
    const timer = setInterval(poll, 2500);
    return () => clearInterval(timer);
  }, [reload]);

  const km = parseAlarmRadiusInput(radius);
  const active = status?.active ?? status?.ringing ?? null;

  const fail = (error: unknown) => {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Verifică permisiunile din setări.';
    Alert.alert('Alarmă GPS', message, [
      {text: 'Închide'},
      {text: 'Setări', onPress: () => Linking.openSettings()},
    ]);
  };

  const persist = async (next: Alarm[]) => {
    await persistArrivalAlarms(next);
    setSaved(next);
  };

  const arm = async (alarm: Alarm) => {
    try {
      await armArrivalAlarm(alarm, route);
      setTimeout(() => reload().catch(fail), 600);
    } catch (error) {
      fail(error);
    }
  };

  const start = (alarm: Alarm) => {
    if (status?.running) {
      Alert.alert('Înlocuiești alarma activă?', alarm.name, [
        {text: 'Renunță'},
        {text: 'Activează', onPress: () => arm(alarm)},
      ]);
      return;
    }
    arm(alarm);
  };

  return (
    <Panel title="Alarme GPS" close={close} color={FEATURE.alarms}>
      <Text style={ui.text}>
        O alarmă activă pe telefon. Dacă ai calculat traseul spre destinație,
        distanța se măsoară pe drum; altfel (sau dacă ieși de pe traseu) în
        linie dreaptă. Dacă ești deja în rază, alarma pornește la prima poziție
        precisă.
      </Text>
      {!ready && (
        <Text style={ui.text}>Monitorizarea necesită modulul Android.</Text>
      )}
      {status?.running || active ? (
        <View style={ui.card}>
          <Text style={ui.head}>
            {status?.running ? 'Monitorizare' : 'Întreruptă · reactivează'} ·{' '}
            {active?.name}
          </Text>
          <Text style={ui.text}>{status?.state ?? ''}</Text>
          <Btn
            label="Oprește alarma"
            press={() => cancelArrivalAlarm().then(reload).catch(fail)}
          />
        </View>
      ) : null}
      {destination ? (
        <>
          <Text style={ui.head}>{destination.name}</Text>
          <View style={ui.wrap}>
            {[2, 5, 10, 20].map(preset => (
              <Btn
                key={preset}
                label={`${preset} km`}
                primary={km === preset}
                press={() => setRadius(String(preset))}
              />
            ))}
          </View>
          <Text style={ui.text}>Rază personalizată în km · 0,1 – 500</Text>
          <TextInput
            value={radius}
            onChangeText={setRadius}
            keyboardType="decimal-pad"
            style={ui.input}
            accessibilityLabel="Rază în kilometri"
          />
          <Btn
            label="Salvează și activează"
            primary
            disabled={!ready || !isValidAlarmRadiusKm(km)}
            press={async () => {
              const {name, latitude, longitude} = destination;
              const alarm: Alarm = {
                id: String(Date.now()),
                name,
                latitude,
                longitude,
                km,
              };
              try {
                await persist([alarm, ...saved]);
                start(alarm);
              } catch (error) {
                fail(error);
              }
            }}
          />
        </>
      ) : (
        <Text style={ui.text}>
          Selectează o destinație pe hartă ca să creezi o alarmă.
        </Text>
      )}
      <Text style={ui.head}>Salvate pe telefon</Text>
      {saved.map(alarm => (
        <View key={alarm.id} style={ui.card}>
          <Text style={ui.text}>
            {alarm.name} · {alarm.km} km
          </Text>
          <View style={ui.wrap}>
            <Btn label="Pe hartă" press={() => preview(alarm)} />
            <Btn label="Activează" press={() => start(alarm)} />
            <Btn
              label="Șterge"
              press={() =>
                Alert.alert('Ștergi alarma?', alarm.name, [
                  {text: 'Nu'},
                  {
                    text: 'Șterge',
                    onPress: async () => {
                      try {
                        if (active?.id === alarm.id) {
                          await cancelArrivalAlarm();
                        }
                        await persist(saved.filter(item => item.id !== alarm.id));
                        await reload();
                      } catch (error) {
                        fail(error);
                      }
                    },
                  },
                ])
              }
            />
          </View>
        </View>
      ))}
      <Text style={ui.text}>
        Verifică volumul alarmelor. GPS-ul slab, restricțiile bateriei și
        oprirea forțată pot întrerupe alerta. După repornire, reactivează
        monitorizarea. Alarmele sunt locale, inclusiv după deconectare.
      </Text>
    </Panel>
  );
}