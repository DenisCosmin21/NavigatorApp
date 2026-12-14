
import {Platform, PermissionsAndroid} from 'react-native';
import Geolocation from 'react-native-geolocation-service';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface LiveCoordinates extends LatLng {
  speed: number | null;
  /** Horizontal accuracy in meters, when the device reports it. */
  accuracy?: number | null;
}

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    const status = await Geolocation.requestAuthorization('whenInUse');
    return status === 'granted';
  }

  const permissions = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  ]);

  return (
    permissions[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED ||
    permissions[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED
  );
}

export function getCurrentCoordinates(): Promise<LatLng & {accuracy?: number | null}> {
  return new Promise(async (resolve, reject) => {
    try {
      const hasPermission = await requestLocationPermission();

      if (!hasPermission) {
        reject(new Error('Location permission denied'));
        return;
      }

      Geolocation.getCurrentPosition(
        position => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy ?? null,
          });
        },
        error => {
          let message = 'Unable to retrieve current location.';

          if (error.code === 1)
            message = 'Location permission was denied.';

          if (error.code === 2)
            message = 'Location provider disabled. Please turn on GPS.';

          if (error.code === 3)
            message = 'Location request timed out.';

          reject(new Error(message));
        },
        {
          enableHighAccuracy: true,
          timeout: 20000,
          // A fix from the last few seconds opens the map at once; the GPS watch refines it.
          maximumAge: 5000,
          forceRequestLocation: true,
          showLocationDialog: true,
        },
      );
    } catch (error) {
      reject(error);
    }
  });
}

export function watchCurrentCoordinates(
  onLocation: (position: LiveCoordinates) => void,
  onError: (message: string) => void,
): () => void {
  const watchId = Geolocation.watchPosition(
    position => {
      onLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        speed: position.coords.speed ?? null,
        accuracy: position.coords.accuracy ?? null,
      });
    },
    error => onError(error.message),
    {
      enableHighAccuracy: true,
      distanceFilter: 0,
      interval: 2000,
      fastestInterval: 1000,
    },
  );

  return () => Geolocation.clearWatch(watchId);
}
