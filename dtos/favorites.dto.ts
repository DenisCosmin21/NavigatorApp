export interface FavoriteLocationDto {
  id?: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface LoadFavoritesResultDto {
  favorites: FavoriteLocationDto[];
  error?: string;
}
