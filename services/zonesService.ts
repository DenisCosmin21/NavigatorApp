import type {ZoneDto} from '../dtos';
import {readZonesRaw, writeZonesRecords} from '../repositories/zonesRepository';
import {makeZone} from '../components/map/zoneMath';

export const MAX_ZONES = 10;

function sanitizeZones(list: unknown): ZoneDto[] {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map(raw => {
      const z = raw as Partial<ZoneDto> | null | undefined;
      return makeZone(
        z?.name ?? '',
        Number(z?.latitude),
        Number(z?.longitude),
        Number(z?.radius),
        String(z?.id ?? ''),
      );
    })
    .filter((z): z is ZoneDto => z !== null && z.id !== '');
}

export async function loadZones(): Promise<ZoneDto[]> {
  try {
    const raw = await readZonesRaw();
    return sanitizeZones(raw);
  } catch {
    return [];
  }
}

export async function addZone(
  current: ZoneDto[],
  name: string,
  latitude: number,
  longitude: number,
  radius: number,
): Promise<{zones: ZoneDto[]; error: string | null}> {
  const zone = makeZone(name, latitude, longitude, radius);
  if (!zone) {
    return {zones: current, error: 'Scrie un nume pentru loc.'};
  }
  if (current.length >= MAX_ZONES) {
    return {
      zones: current,
      error: `Poți avea cel mult ${MAX_ZONES} locuri.`,
    };
  }
  if (current.some(z => z.name.toLowerCase() === zone.name.toLowerCase())) {
    return {zones: current, error: 'Ai deja un loc cu acest nume.'};
  }

  const updated = [...current, zone];
  await writeZonesRecords(updated);
  return {zones: updated, error: null};
}

export async function removeZone(
  current: ZoneDto[],
  id: string,
): Promise<ZoneDto[]> {
  const updated = current.filter(zone => zone.id !== id);
  await writeZonesRecords(updated);
  return updated;
}
