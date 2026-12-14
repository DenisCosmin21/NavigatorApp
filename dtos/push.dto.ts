export type PushEventDto =
  | {type: 'request'; to: string}
  | {type: 'live'; sos?: boolean}
  | {type: 'group'; gid: string}
  | {type: 'added'; gid: string}
  | {type: 'arrived'; dest?: string}
  | {type: 'zone'; name: string; enter: boolean; gid?: string};

export interface PushRegistrationDto {
  uid: string;
  token: string;
}
