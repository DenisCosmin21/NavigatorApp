export interface ArrivalAlarmDto {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  km: number;
}

export interface ArrivalAlarmArmPayloadDto extends ArrivalAlarmDto {
  route?: number[][];
}

export interface ArrivalServiceStatusDto {
  running: boolean;
  state: string;
  active: ArrivalAlarmDto | null;
  ringing: ArrivalAlarmDto | null;
  saved: ArrivalAlarmDto[];
}
