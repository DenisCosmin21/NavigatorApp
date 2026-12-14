import type {NamedPlaceDto} from './common.dto';
import type {RouteDataDto} from './navigation.dto';
import type {ZoneDto} from './zones.dto';

export interface PersonDto {
  uid: string;
  username: string;
  displayName: string;
}

export interface RawPersonRecordDto {
  username?: unknown;
  displayName?: unknown;
}

export interface RawLivePositionDto {
  latitude: number;
  longitude: number;
  updatedAt: number;
  until: number;
  dest?: string;
  eta?: number;
  sos?: boolean;
  path?: string;
  name?: string;
}

export interface FriendLocationDto extends PersonDto {
  latitude: number;
  longitude: number;
  updatedAt: number;
  until: number;
  /** "Sunt pe drum": where they're heading and when they should arrive (ms). */
  dest?: string;
  eta?: number;
  /** SOS: they asked for help. */
  sos?: boolean;
  /** "Sunt pe drum": the planned route still ahead, "lat,lng;…". */
  path?: string;
}

export interface SharePositionExtrasDto {
  dest?: string;
  sos?: boolean;
  name?: string;
  path?: string | null;
}

export type ClaimUsernameResultDto = 'ok' | 'invalid' | 'taken';
export type ChangeUsernameResultDto = 'ok' | 'invalid' | 'taken' | 'same';
export type FriendRequestResultDto =
  | 'sent'
  | 'accepted'
  | 'not_found'
  | 'self'
  | 'already_friends'
  | 'error';

export interface GroupDto {
  id: string;
  name: string;
  owner: string;
  members: PersonDto[];
}

export interface RawGroupRecordDto {
  name?: unknown;
  owner?: unknown;
  members?: Record<string, boolean>;
}

/** A group member's position, as shown on the map. */
export interface GroupLocationDto extends FriendLocationDto {
  groupId: string;
  groupName: string;
}

/** Who sees me: all my friends, or one group. */
export type ShareAudienceDto =
  | {kind: 'friends'}
  | {kind: 'group'; groupId: string; groupName: string};

export interface ShareOptionsDto {
  audience?: ShareAudienceDto;
  /** "Sunt pe drum": stop on arrival there and publish an ETA. */
  target?: NamedPlaceDto;
  route?: number[][] | null;
  routeData?: RouteDataDto | null;
  sos?: boolean;
}

export interface NativeLiveShareStatusDto {
  running: boolean;
  uid?: string;
  until?: number;
  dest?: NamedPlaceDto | null;
  eta?: number | null;
  meta?: {audience?: ShareAudienceDto};
  sos?: boolean;
  paths?: string[];
}

export interface NativeLiveShareConfigDto {
  uid: string;
  until: number;
  paths: string[];
  title: string;
  sos: boolean;
  meta: {audience: ShareAudienceDto};
  idToken: string;
  refreshToken: string;
  apiKey: string;
  dbUrl: string;
  dbQuery: string;
  tokenUrl: string;
  notifyUrl: string;
  arrivalNotify: boolean;
  zones: ZoneDto[];
  zoneAlerts: boolean;
  dest?: NamedPlaceDto;
  route?: number[][];
  routeMeters?: number;
  routeSeconds?: number;
}
