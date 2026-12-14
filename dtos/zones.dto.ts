export interface ZoneDto {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
}

/** zone id -> am I inside it (unknown until the first good fix). */
export type ZoneStatesDto = Record<string, boolean>;

export interface ZoneEventDto {
  zone: ZoneDto;
  enter: boolean;
}

/** My places and the zone-alert switch (Funcții). */
export interface ZoneSetupDto {
  zones: ZoneDto[];
  enabled: boolean;
}
