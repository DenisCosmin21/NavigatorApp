import type {CoordinatesDto} from './common.dto';

export type TravelModeDto = 'DRIVE' | 'WALK';

/** One turn of the route: what to do at `start` (e.g. "Virează la stânga pe Bd. Unirii"). */
export interface RouteStepDto {
  instruction: string;
  maneuver: string;
  distanceMeters: number;
  start: CoordinatesDto;
}

export interface RouteDataDto {
  coordinates: CoordinatesDto[];
  distanceMeters: number;
  durationSeconds: number;
  /** Turn-by-turn steps, in Romanian; empty if the API sent none. */
  steps?: RouteStepDto[];
}

export interface ApiRouteStepDto {
  distanceMeters?: number;
  startLocation?: {latLng?: {latitude?: number; longitude?: number}};
  navigationInstruction?: {maneuver?: string; instructions?: string};
}

export interface ApiRouteLegDto {
  steps?: ApiRouteStepDto[];
}

export interface ApiComputedRouteDto {
  duration?: string;
  distanceMeters?: number;
  polyline?: {encodedPolyline?: string};
  legs?: ApiRouteLegDto[];
}

export interface ApiComputeRoutesResponseDto {
  routes?: ApiComputedRouteDto[];
  error?: {message?: string};
}

export interface NavStepDto {
  instruction: string;
  maneuver: string;
  at: number;
}

export interface NavRouteDto {
  points: CoordinatesDto[];
  along: number[];
  total: number;
  seconds: number;
  steps: NavStepDto[];
  end: CoordinatesDto;
}

export interface NavNextTurnDto {
  instruction: string;
  maneuver: string;
  inMeters: number;
}

export interface NavInfoDto {
  /** Meters from the route; large = I left it. */
  off: number;
  remainingMeters: number;
  remainingSeconds: number;
  next: NavNextTurnDto | null;
  /** Direction of the road ahead, for the camera (degrees from north). */
  bearing: number;
  /** The part of the route still ahead, starting where I am. */
  ahead: CoordinatesDto[];
  index: number;
  arrived: boolean;
}
