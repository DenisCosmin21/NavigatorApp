// V3: crash detection. A strong impact (accelerometer, in g) while the phone was moving at
// driving speed in the last seconds. Pure logic here (unit-tested in __tests__/crash.test.ts);
// the sensor hook is below.
import {useEffect, useRef} from 'react';
import {Accelerometer} from 'expo-sensors';

export const IMPACT_G = 4;
export const MIN_SPEED_KMH = 20;
const SPEED_WINDOW_MS = 15_000;
const COOLDOWN_MS = 60_000;

export function createCrashDetector() {
  let lastFastAt = -Infinity;
  let lastCrashAt = -Infinity;
  return {
    /** GPS speed reports (km/h). */
    speed(kmh: number | null, now: number) {
      if (kmh != null && kmh >= MIN_SPEED_KMH) lastFastAt = now;
    },
    /** Accelerometer sample in g; true when it looks like a crash. */
    sample(x: number, y: number, z: number, now: number) {
      const g = Math.sqrt(x * x + y * y + z * z);
      if (g < IMPACT_G) return false;
      if (now - lastFastAt > SPEED_WINDOW_MS) return false;
      if (now - lastCrashAt < COOLDOWN_MS) return false;
      lastCrashAt = now;
      return true;
    },
  };
}

/** Listens to the accelerometer while enabled; onCrash fires on a likely crash. */
export function useCrashDetection(enabled: boolean, speedKmh: number | null, onCrash: () => void) {
  const detector = useRef(createCrashDetector()).current;
  const callback = useRef(onCrash);
  callback.current = onCrash;

  useEffect(() => {
    detector.speed(speedKmh, Date.now());
  }, [detector, speedKmh]);

  useEffect(() => {
    if (!enabled) return;
    let subscription: {remove(): void} | null = null;
    let active = true;
    Accelerometer.isAvailableAsync()
      .then(available => {
        if (!available || !active) return;
        Accelerometer.setUpdateInterval(50);
        subscription = Accelerometer.addListener(({x, y, z}) => {
          if (detector.sample(x, y, z, Date.now())) callback.current();
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [enabled, detector]);
}
