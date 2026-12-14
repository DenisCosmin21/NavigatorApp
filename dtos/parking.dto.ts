export interface ParkingSpotDto {
  latitude: number;
  longitude: number;
  savedAt: number;
  /** Epoch ms when the parking ticket runs out (optional). */
  paidUntil?: number;
}
