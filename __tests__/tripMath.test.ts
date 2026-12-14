import {addDriving, computeStats, dayKey, trimLog, type Trip} from '../components/map/tripMath';

const NOW = new Date(2026, 11, 14, 18, 30).getTime(); // a Monday evening

describe('trip statistics', () => {
  it('adds driving to today and ignores nonsense stretches', () => {
    let log = addDriving({}, NOW, 500, 30);
    log = addDriving(log, NOW, 500, 30);
    expect(log[dayKey(NOW)].km).toBeCloseTo(1);
    expect(log[dayKey(NOW)].minutes).toBeCloseTo(1);
    expect(addDriving(log, NOW, 50_000, 10)).toBe(log); // teleport
    expect(addDriving(log, NOW, 100, 600)).toBe(log); // GPS gap
    expect(addDriving(log, NOW, -5, 5)).toBe(log);
  });

  it('summarises the week and the trips', () => {
    const yesterday = NOW - 86_400_000;
    const log = {[dayKey(NOW)]: {km: 12, minutes: 24}, [dayKey(yesterday)]: {km: 8, minutes: 16}};
    const trips: Trip[] = [
      {at: NOW, dest: 'Birou', km: 12, minutes: 24},
      {at: NOW - 3600_000, dest: 'Birou', km: 12, minutes: 24},
      {at: yesterday, dest: 'Acasă', km: 20, minutes: 30},
    ];
    const stats = computeStats(log, trips, NOW);
    expect(stats.week).toHaveLength(7);
    expect(stats.week[6].today).toBe(true);
    expect(stats.weekKm).toBe(20);
    expect(stats.averageSpeed).toBeCloseTo(30);
    expect(stats.longestKm).toBe(20);
    expect(stats.top[0]).toEqual({name: 'Birou', count: 2});
    expect(stats.busiestDay).toBe('luni');
    expect(stats.busiestHour).toBe('18:00–19:00');
  });

  it('has no averages or busiest times without data', () => {
    const stats = computeStats({}, [], NOW);
    expect(stats.averageSpeed).toBeNull();
    expect(stats.busiestDay).toBeNull();
    expect(stats.top).toEqual([]);
  });

  it('drops old days', () => {
    const old = NOW - 200 * 86_400_000;
    const log = trimLog({[dayKey(old)]: {km: 1, minutes: 1}, [dayKey(NOW)]: {km: 1, minutes: 1}}, NOW);
    expect(Object.keys(log)).toEqual([dayKey(NOW)]);
  });
});
