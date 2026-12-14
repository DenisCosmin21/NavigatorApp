export const PREFERENCE_KEYS = {
  /** Parking panel: "paid until" with a reminder before it expires. */
  parkingTimer: '@navigator_pref_parking_timer',
  /** Tell friends when I reach a destination I was sharing my way to. */
  arrivalNotify: '@navigator_pref_arrival_notify',
  /** While sharing: tell who sees me when I reach or leave one of my places. */
  zoneAlerts: '@navigator_pref_zone_alerts',
} as const;

export type PreferenceKeyDto =
  (typeof PREFERENCE_KEYS)[keyof typeof PREFERENCE_KEYS];

export type WidgetPinResultDto = 'added' | 'asked' | 'unsupported';

export interface WidgetPlaceDto {
  name: string;
  latitude: number;
  longitude: number;
  label: string;
}
