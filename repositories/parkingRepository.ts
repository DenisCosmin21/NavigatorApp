import AsyncStorage from '@react-native-async-storage/async-storage';
import {NativeModules} from 'react-native';

import type {ParkingSpotDto} from '../dtos';

const PARKING_STORAGE_KEY = '@navigator_parking';

type ParkingReminderNativeModule = {
  schedule(at: number, text: string): Promise<boolean>;
  cancel(): Promise<boolean>;
};

function getReminderModule(): ParkingReminderNativeModule | undefined {
  return NativeModules.ParkingReminder as
    | ParkingReminderNativeModule
    | undefined;
}

export async function readParkingSpotRaw(): Promise<unknown> {
  const raw = await AsyncStorage.getItem(PARKING_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function writeParkingSpotRecord(
  spot: ParkingSpotDto,
): Promise<void> {
  await AsyncStorage.setItem(PARKING_STORAGE_KEY, JSON.stringify(spot));
}

export async function deleteParkingSpotRecord(): Promise<void> {
  await AsyncStorage.removeItem(PARKING_STORAGE_KEY);
}

export async function scheduleNativeParkingReminder(
  at: number,
  text: string,
): Promise<void> {
  await getReminderModule()?.schedule(at, text).catch(() => {});
}

export async function cancelNativeParkingReminder(): Promise<void> {
  await getReminderModule()?.cancel().catch(() => {});
}
