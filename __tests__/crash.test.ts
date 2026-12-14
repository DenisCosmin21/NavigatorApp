import {createCrashDetector} from '../components/social/crash';

jest.mock('expo-sensors', () => ({Accelerometer: {}}));

describe('crash detection', () => {
  it('needs driving speed in the last seconds', () => {
    const detector = createCrashDetector();
    expect(detector.sample(0, 0, 6, 1000)).toBe(false); // phone dropped while standing
    detector.speed(45, 2000);
    expect(detector.sample(0, 0, 6, 5000)).toBe(true);
  });

  it('ignores normal bumps and old speed', () => {
    const detector = createCrashDetector();
    detector.speed(60, 0);
    expect(detector.sample(0.5, 0.5, 1.5, 1000)).toBe(false);
    expect(detector.sample(5, 0, 0, 20_000)).toBe(false);
  });

  it('fires once per minute', () => {
    const detector = createCrashDetector();
    detector.speed(30, 0);
    expect(detector.sample(4, 2, 1, 100)).toBe(true);
    detector.speed(30, 200);
    expect(detector.sample(4, 2, 1, 300)).toBe(false);
  });
});
