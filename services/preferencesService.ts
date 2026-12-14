import {
  PREFERENCE_KEYS,
  type PreferenceKeyDto,
  type WidgetPinResultDto,
  type WidgetPlaceDto,
} from '../dtos';
import {
  requestNativePinWidget,
  updateNativeWidgetPlaces,
} from '../repositories/nativeDeviceRepository';
import {
  CRASH_DETECTION_STORAGE_KEY,
  MENU_HINT_STORAGE_KEY,
  ONBOARDING_STORAGE_KEY,
  readSosContactsRaw,
  readStorageItem,
  writeSosContactsRecords,
  writeStorageItem,
} from '../repositories/preferencesRepository';
import {cleanPhone} from '../components/social/sos';

export const PREF = PREFERENCE_KEYS;
export const MAX_SOS_CONTACTS = 5;

const PREF_DEFAULTS: Record<PreferenceKeyDto, boolean> = {
  [PREF.parkingTimer]: true,
  [PREF.arrivalNotify]: false,
  [PREF.zoneAlerts]: true,
};

export function getPreferenceDefault(key: PreferenceKeyDto): boolean {
  return PREF_DEFAULTS[key] ?? false;
}

export async function readPreference(key: PreferenceKeyDto): Promise<boolean> {
  const raw = await readStorageItem(key).catch(() => null);
  return raw === null ? getPreferenceDefault(key) : raw === 'yes';
}

export async function writePreference(
  key: PreferenceKeyDto,
  value: boolean,
): Promise<void> {
  await writeStorageItem(key, value ? 'yes' : 'no');
}

export async function shouldShowOnboarding(): Promise<boolean> {
  const value = await readStorageItem(ONBOARDING_STORAGE_KEY).catch(() => null);
  return value !== 'done';
}

export async function markOnboardingDone(): Promise<void> {
  await writeStorageItem(ONBOARDING_STORAGE_KEY, 'done').catch(() => {});
}

export async function shouldShowMenuHint(): Promise<boolean> {
  const seen = await readStorageItem(MENU_HINT_STORAGE_KEY).catch(() => null);
  return !seen;
}

export async function markMenuHintSeen(): Promise<void> {
  await writeStorageItem(MENU_HINT_STORAGE_KEY, '1').catch(() => {});
}

export async function readCrashDetectionEnabled(): Promise<boolean> {
  const value = await readStorageItem(CRASH_DETECTION_STORAGE_KEY).catch(
    () => null,
  );
  return value !== 'off';
}

export async function writeCrashDetectionEnabled(
  enabled: boolean,
): Promise<void> {
  await writeStorageItem(
    CRASH_DETECTION_STORAGE_KEY,
    enabled ? 'on' : 'off',
  ).catch(() => {});
}

export async function loadSosContacts(): Promise<string[]> {
  const list = await readSosContactsRaw();
  return Array.isArray(list)
    ? list.filter((item): item is string => typeof item === 'string')
    : [];
}

export async function saveSosContacts(contacts: string[]): Promise<string[]> {
  const sanitized = contacts.slice(0, MAX_SOS_CONTACTS);
  await writeSosContactsRecords(sanitized).catch(() => {});
  return sanitized;
}

export function addSosContactToList(
  current: string[],
  rawPhone: string,
): {contacts: string[]; error: string | null} {
  const value = cleanPhone(rawPhone);
  if (!value) {
    return {
      contacts: current,
      error: 'Scrie un număr de telefon, de exemplu +40712345678.',
    };
  }
  if (current.includes(value)) {
    return {contacts: current, error: null};
  }
  return {
    contacts: [...current, value].slice(0, MAX_SOS_CONTACTS),
    error: null,
  };
}

export async function syncWidgetPlaces(places: WidgetPlaceDto[]): Promise<void> {
  await updateNativeWidgetPlaces(places);
}

export async function pinHomeScreenWidget(): Promise<WidgetPinResultDto> {
  return requestNativePinWidget();
}
