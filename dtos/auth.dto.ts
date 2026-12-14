export interface AuthUserDto {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface AuthSessionTokensDto {
  uid: string;
  idToken: string;
  refreshToken: string;
}

export interface AuthCredentialsDto {
  email: string;
  password: string;
}

export interface RegisterUserDto extends AuthCredentialsDto {
  displayName: string;
}

export interface UserProfileDto {
  displayName: string;
}

export interface DestinationHistoryItemDto {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface RegisterResultDto {
  user: AuthUserDto;
  profileSynced: boolean;
}
