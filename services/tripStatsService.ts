import type {
  DayLogDto,
  TripRecordDto,
  TripStatsStoredDto,
} from '../dtos';
import {
  readTripStatsRaw,
  writeTripStatsRecord,
} from '../repositories/tripStatsRepository';
import {addDriving, computeStats, trimLog} from '../components/map/tripMath';

export {addDriving, computeStats, trimLog};

export const MAX_STORED_TRIPS = 500;
/** Slower than this isn't driving (walking, standing with GPS drift). */
export const DRIVING_MIN_KMH = 15;
export const STATS_SAVE_INTERVAL_MS = 30_000;

export const EMPTY_TRIP_STATS: TripStatsStoredDto = {
  log: {},
  trips: [],
  parkings: 0,
};

export async function loadTripStats(): Promise<TripStatsStoredDto> {
  try {
    const parsed = await readTripStatsRaw();
    return {
      log: parsed?.log ?? {},
      trips: Array.isArray(parsed?.trips) ? parsed.trips : [],
      parkings: typeof parsed?.parkings === 'number' ? parsed.parkings : 0,
    };
  } catch {
    return EMPTY_TRIP_STATS;
  }
}

/** Merges any pre-load in-memory trips/parkings on top of loaded storage so early actions aren't lost. */
export function mergeLoadedTripStats(
  stored: TripStatsStoredDto,
  pending: TripStatsStoredDto,
): TripStatsStoredDto {
  const mergedLog: DayLogDto = {...stored.log};
  for (const [day, entry] of Object.entries(pending.log)) {
    const base = mergedLog[day] ?? {km: 0, minutes: 0};
    mergedLog[day] = {
      km: base.km + entry.km,
      minutes: base.minutes + entry.minutes,
    };
  }

  const mergedTrips: TripRecordDto[] = [...stored.trips, ...pending.trips].slice(
    -MAX_STORED_TRIPS,
  );

  return {
    log: mergedLog,
    trips: mergedTrips,
    parkings: stored.parkings + pending.parkings,
  };
}

export async function saveTripStats(data: TripStatsStoredDto): Promise<void> {
  await writeTripStatsRecord(data).catch(() => {});
}
