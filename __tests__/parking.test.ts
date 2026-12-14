import {duration, REMIND_BEFORE_MS} from '../components/map/parkingTime';

describe('parking helpers', () => {
  it('formats how long the car has been parked', () => {
    expect(duration(20_000)).toBe('sub un minut');
    expect(duration(35 * 60_000)).toBe('35 min');
    expect(duration(80 * 60_000)).toBe('1 h 20 min');
    expect(duration(2 * 3600_000)).toBe('2 h');
  });

  it('reminds 10 minutes before the ticket runs out', () => {
    expect(REMIND_BEFORE_MS).toBe(600_000);
  });
});
