import AsyncStorage from '@react-native-async-storage/async-storage';

export const ONBOARDING_STORAGE_KEY = '@navigator_onboarding_v1';
export const CRASH_DETECTION_STORAGE_KEY = '@navigator_crash_detection';
export const SOS_CONTACTS_STORAGE_KEY = '@navigator_sos_contacts';
export const MENU_HINT_STORAGE_KEY = '@navigator_hint_menu_v1';

export async function readStorageItem(key: string): Promise<string | null> {
  return AsyncStorage.getItem(key);
}

export async function writeStorageItem(
  key: string,
  value: string,
): Promise<void> {
  await AsyncStorage.setItem(key, value);
}

export async function readSosContactsRaw(): Promise<unknown> {
  const raw = await AsyncStorage.getItem(SOS_CONTACTS_STORAGE_KEY).catch(
    () => null,
  );
  if (!raw) {
    return [];
  }
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function writeSosContactsRecords(
  contacts: string[],
): Promise<void> {
  await AsyncStorage.setItem(
    SOS_CONTACTS_STORAGE_KEY,
    JSON.stringify(contacts),
  );
}
