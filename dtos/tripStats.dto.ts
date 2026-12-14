export interface TripRecordDto {
  at: number;
  dest: string;
  km: number;
  minutes: number;
}

export interface DayDrivingSummaryDto {
  km: number;
  minutes: number;
}

/** Driven distance and time per calendar day, keyed "YYYY-MM-DD". */
export type DayLogDto = Record<string, DayDrivingSummaryDto>;

export interface TripStatsStoredDto {
  log: DayLogDto;
  trips: TripRecordDto[];
  parkings: number;
}

export interface WeekDayStatDto {
  key: string;
  label: string;
  km: number;
  minutes: number;
  today: boolean;
}

export interface TopDestinationStatDto {
  name: string;
  count: number;
}

export interface TripStatsSummaryDto {
  /** Last 7 days, oldest first. */
  week: WeekDayStatDto[];
  weekKm: number;
  weekMinutes: number;
  trips: number;
  longestKm: number;
  /** km/h over the last 7 days of driving; null without data. */
  averageSpeed: number | null;
  top: TopDestinationStatDto[];
  busiestDay: string | null;
  busiestHour: string | null;
}
