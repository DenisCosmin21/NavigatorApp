// V3: where the car is, for how long, and until when the ticket is paid (optional reminder).
import React, {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';

import {Btn, Panel} from './Panel';
import {FEATURE, themed} from './theme';
import {clock, duration, REMIND_BEFORE_MS, type ParkingSpot} from './map/useParking';

const STEPS = [
  {label: '30 min', ms: 30 * 60 * 1000},
  {label: '1 h', ms: 60 * 60 * 1000},
  {label: '2 h', ms: 2 * 60 * 60 * 1000},
];

export function ParkingPanel({
  spot,
  timer,
  close,
  goToCar,
  parkHere,
  forget,
  setPaidUntil,
}: {
  spot: ParkingSpot;
  /** The "Parking timer" switch from Funcții. */
  timer: boolean;
  close: () => void;
  goToCar: () => void;
  parkHere: () => void;
  forget: () => void;
  setPaidUntil: (at: number | null) => void;
}) {
  const s = useStyles();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const left = spot.paidUntil ? spot.paidUntil - now : null;
  const expired = left !== null && left <= 0;
  const soon = left !== null && left > 0 && left <= REMIND_BEFORE_MS;
  const tone = expired ? FEATURE.sos : soon ? FEATURE.alarms : FEATURE.stats;

  return (
    <Panel title="Mașina mea" close={close} color={FEATURE.parking}>
      <View style={s.hero}>
        <MaterialCommunityIcons name="car" size={30} color={FEATURE.parking} />
        <View style={s.heroText}>
          <Text style={s.big}>Parcat de {duration(now - spot.savedAt)}</Text>
          <Text style={s.small}>de la {clock(spot.savedAt)}</Text>
        </View>
      </View>

      {timer && (
        <View style={s.section}>
          <Text style={s.heading}>Plătit până la</Text>
          {spot.paidUntil ? (
            <View style={[s.paid, {borderColor: tone}]}>
              <Text style={[s.paidTime, {color: tone}]}>{clock(spot.paidUntil)}</Text>
              <Text style={s.small}>
                {expired ? 'A expirat.' : `Mai ai ${duration(left ?? 0)}. Te anunț cu 10 min înainte.`}
              </Text>
            </View>
          ) : (
            <Text style={s.small}>Alege cât ai plătit și te anunț înainte să expire.</Text>
          )}
          <View style={s.row}>
            {STEPS.map(step => (
              <Btn
                key={step.label}
                label={spot.paidUntil ? '+ ' + step.label : step.label}
                color={FEATURE.parking}
                press={() => setPaidUntil((spot.paidUntil && !expired ? spot.paidUntil : Date.now()) + step.ms)}
              />
            ))}
            {spot.paidUntil ? <Btn label="Fără limită" press={() => setPaidUntil(null)} /> : null}
          </View>
        </View>
      )}

      <View style={s.section}>
        <Btn label="Du-mă la mașină" primary color={FEATURE.parking} press={goToCar} />
        <View style={s.row}>
          <Btn label="Parchez aici" press={parkHere} />
          <Btn label="Șterge" press={forget} />
        </View>
      </View>
    </Panel>
  );
}

const useStyles = themed(t =>
  StyleSheet.create({
    hero: {flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.card, borderRadius: 18, padding: 16},
    heroText: {flex: 1},
    big: {color: t.text, fontSize: 20, fontWeight: '800'},
    small: {color: t.muted, fontSize: 13, marginTop: 2},
    section: {marginTop: 16, gap: 10},
    heading: {color: t.text, fontSize: 16, fontWeight: '800'},
    row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    paid: {borderWidth: 2, borderRadius: 16, padding: 12, backgroundColor: t.card},
    paidTime: {fontSize: 30, fontWeight: '900'},
  }),
);
