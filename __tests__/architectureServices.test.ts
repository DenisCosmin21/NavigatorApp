jest.mock('../repositories/alarmsRepository', () => ({
  isArrivalNativeAvailable: jest.fn(() => true),
  fetchRawArrivalStatus: jest.fn(),
  saveArrivalAlarmRecords: jest.fn(),
  armNativeArrivalAlarm: jest.fn(),
  cancelNativeArrivalAlarm: jest.fn(),
  requestArrivalPermissions: jest.fn(async () => true),
}));

jest.mock('../repositories/zonesRepository', () => ({
  readZonesRaw: jest.fn(async () => []),
  writeZonesRecords: jest.fn(async () => {}),
}));

jest.mock('../repositories/preferencesRepository', () => ({
  ONBOARDING_STORAGE_KEY: '@navigator_onboarding_v1',
  CRASH_DETECTION_STORAGE_KEY: '@navigator_crash_detection',
  SOS_CONTACTS_STORAGE_KEY: '@navigator_sos_contacts',
  readStorageItem: jest.fn(async () => null),
  writeStorageItem: jest.fn(async () => {}),
  readSosContactsRaw: jest.fn(async () => []),
  writeSosContactsRecords: jest.fn(async () => {}),
}));

jest.mock('../repositories/nativeDeviceRepository', () => ({
  requestNativePinWidget: jest.fn(async () => 'unsupported'),
  updateNativeWidgetPlaces: jest.fn(async () => {}),
}));

jest.mock('../repositories/tripStatsRepository', () => ({
  readTripStatsRaw: jest.fn(async () => null),
  writeTripStatsRecord: jest.fn(async () => {}),
}));

import {fetchRawArrivalStatus} from '../repositories/alarmsRepository';
import {
  fetchArrivalStatus,
  isValidAlarmRadiusKm,
  parseAlarmRadiusInput,
} from '../services/alarmsService';
import {
  addSosContactToList,
  MAX_SOS_CONTACTS,
  PREF,
  readPreference,
} from '../services/preferencesService';
import {mergeLoadedTripStats} from '../services/tripStatsService';
import {addZone} from '../services/zonesService';

describe('refactored services architecture', () => {
  it('safely parses malformed native alarm JSON without throwing', async () => {
    (fetchRawArrivalStatus as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({
        running: true,
        state: 'Activă',
        saved: 'not-valid-json',
        active: '{bad',
        ringing: null,
      }),
    );

    const status = await fetchArrivalStatus();
    expect(status).toEqual({
      running: true,
      state: 'Activă',
      saved: [],
      active: null,
      ringing: null,
    });
    expect(parseAlarmRadiusInput('2,5')).toBe(2.5);
    expect(isValidAlarmRadiusKm(0.05)).toBe(false);
    expect(isValidAlarmRadiusKm(5)).toBe(true);
    expect(isValidAlarmRadiusKm(501)).toBe(false);
  });

  it('merges pre-load trip stats on top of persisted stats', () => {
    const merged = mergeLoadedTripStats(
      {
        log: {'2026-12-14': {km: 10, minutes: 20}},
        trips: [{at: 1, dest: 'Birou', km: 10, minutes: 20}],
        parkings: 2,
      },
      {
        log: {'2026-12-14': {km: 3, minutes: 6}},
        trips: [{at: 2, dest: 'Acasă', km: 3, minutes: 6}],
        parkings: 1,
      },
    );

    expect(merged.log['2026-12-14']).toEqual({km: 13, minutes: 26});
    expect(merged.trips).toHaveLength(2);
    expect(merged.parkings).toBe(3);
  });

  it('enforces zone validation and duplicate name rules', async () => {
    const first = await addZone([], 'Acasă', 44.4, 26.1, 200);
    expect(first.error).toBeNull();
    expect(first.zones).toHaveLength(1);

    const dup = await addZone(first.zones, 'acasă', 44.4, 26.1, 200);
    expect(dup.error).toBe('Ai deja un loc cu acest nume.');
  });

  it('enforces SOS contact validation, deduplication, and max limit', async () => {
    const invalid = addSosContactToList([], 'abc');
    expect(invalid.error).toBeTruthy();

    let list: string[] = [];
    for (let i = 0; i < MAX_SOS_CONTACTS + 2; i++) {
      list = addSosContactToList(list, `+4071234567${i}`).contacts;
    }
    expect(list).toHaveLength(MAX_SOS_CONTACTS);
    expect(await readPreference(PREF.parkingTimer)).toBe(true);
    expect(await readPreference(PREF.arrivalNotify)).toBe(false);
  });
});
