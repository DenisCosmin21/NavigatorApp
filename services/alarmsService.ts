import type {
  ArrivalAlarmDto,
  ArrivalServiceStatusDto,
  RouteDataDto,
} from '../dtos';
import {
  armNativeArrivalAlarm,
  cancelNativeArrivalAlarm,
  fetchRawArrivalStatus,
  isArrivalNativeAvailable,
  requestArrivalPermissions,
  saveArrivalAlarmRecords,
} from '../repositories/alarmsRepository';
import {routePoints} from '../components/map/routePoints';

export const MIN_ALARM_RADIUS_KM = 0.1;
export const MAX_ALARM_RADIUS_KM = 500;

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isValidAlarmRadiusKm(km: number): boolean {
  return Number.isFinite(km) && km >= MIN_ALARM_RADIUS_KM && km <= MAX_ALARM_RADIUS_KM;
}

export function parseAlarmRadiusInput(raw: string): number {
  return Number(raw.replace(',', '.'));
}

export function isAlarmsSupported(): boolean {
  return isArrivalNativeAvailable();
}

export async function fetchArrivalStatus(): Promise<ArrivalServiceStatusDto | null> {
  const rawStatus = await fetchRawArrivalStatus();
  if (!rawStatus) {
    return null;
  }
  const parsed = safeJsonParse<Record<string, unknown>>(rawStatus, {});
  const saved = safeJsonParse<ArrivalAlarmDto[]>(parsed.saved, []);
  const active = safeJsonParse<ArrivalAlarmDto | null>(parsed.active, null);
  const ringing = safeJsonParse<ArrivalAlarmDto | null>(parsed.ringing, null);

  return {
    running: Boolean(parsed.running),
    state: typeof parsed.state === 'string' ? parsed.state : '',
    active,
    ringing,
    saved: Array.isArray(saved) ? saved : [],
  };
}

export async function fetchActiveAlarm(): Promise<ArrivalAlarmDto | null> {
  try {
    const status = await fetchArrivalStatus();
    if (!status || !status.running) {
      return null;
    }
    return status.active;
  } catch {
    return null;
  }
}

export async function persistArrivalAlarms(
  alarms: ArrivalAlarmDto[],
): Promise<void> {
  await saveArrivalAlarmRecords(alarms);
}

export async function armArrivalAlarm(
  alarm: ArrivalAlarmDto,
  route: RouteDataDto | null,
): Promise<void> {
  const granted = await requestArrivalPermissions();
  if (!granted) {
    throw new Error('Permite locația precisă și notificările pentru alarmă.');
  }
  const points = routePoints(route, alarm);
  await armNativeArrivalAlarm(points ? {...alarm, route: points} : alarm);
}

export async function cancelArrivalAlarm(): Promise<void> {
  await cancelNativeArrivalAlarm();
}
