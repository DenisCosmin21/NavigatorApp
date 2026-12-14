export interface CoordinatesDto {
  latitude: number;
  longitude: number;
}

export interface NamedPlaceDto extends CoordinatesDto {
  name: string;
}

export type UnsubscribeFn = () => void;
