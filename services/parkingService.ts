import type {ParkingSpotDto} from '../dtos';
import {
  cancelNativeParkingReminder,
  deleteParkingSpotRecord,
  readParkingSpotRaw,
  scheduleNativeParkingReminder,
  writeParkingSpotRecord,
} from '../repositories/parkingRepository';
import {requestAndroidNotificationPermission} from '../repositories/nativeDeviceRepository';
import {
  clock,
  duration,
  REMIND_BEFORE_MS,
} from '../components/map/parkingTime';

export {clock, duration, REMIND_BEFORE_MS};

export function isValidParkingSpot(value: unknown): value is ParkingSpotDto {
  const spot = value as ParkingSpotDto | null;
  return (
    !!spot &&
    typeof spot.latitude === 'number' &&
    typeof spot.longitude === 'number' &&
    typeof spot.savedAt === 'number' &&
    (spot.paidUntil === undefined || typeof spot.paidUntil === 'number')
  );
}

export async function loadParkingSpot(): Promise<ParkingSpotDto | null> {
  try {
    const parsed = await readParkingSpotRaw();
    return isValidParkingSpot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveParkingSpot(
  latitude: number,
  longitude: number,
): Promise<ParkingSpotDto> {
  const next: ParkingSpotDto = {latitude, longitude, savedAt: Date.now()};
  await writeParkingSpotRecord(next);
  await cancelNativeParkingReminder();
  return next;
}

export async function clearParkingSpot(): Promise<void> {
  await deleteParkingSpotRecord();
  await cancelNativeParkingReminder();
}

export async function updateParkingPaidUntil(
  spot: ParkingSpotDto,
  paidUntil: number | null,
): Promise<ParkingSpotDto> {
  const next: ParkingSpotDto = {
    latitude: spot.latitude,
    longitude: spot.longitude,
    savedAt: spot.savedAt,
    ...(paidUntil !== null ? {paidUntil} : {}),
  };

  await writeParkingSpotRecord(next);
  await cancelNativeParkingReminder();

  if (paidUntil !== null) {
    await requestAndroidNotificationPermission();
    const remindAt = Math.max(Date.now() + 5000, paidUntil - REMIND_BEFORE_MS);
    await scheduleNativeParkingReminder(
      remindAt,
      `Plătit până la ${clock(paidUntil)}. Prelungește sau mută mașina.`,
    );
  }

  return next;
}

/** "chiar acum", "acum 5 min", "acum 2 h" or "12.3 18:40" label for when the car was parked. */
export function parkedAgo(savedAt: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - savedAt) / 60000));
  if (minutes < 1) {
    return 'chiar acum';
  }
  if (minutes < 60) {
    return `acum ${minutes} min`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `acum ${hours} h`;
  }
  const date = new Date(savedAt);
  return `${date.getDate()}.${date.getMonth() + 1} ${date.getHours()}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}
