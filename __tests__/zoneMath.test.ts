import {EXIT_MARGIN_M, makeZone, meters, zoneStep, type Zone} from '../components/map/zoneMath';

const home: Zone = {id: 'h', name: 'Acasă', latitude: 44.4268, longitude: 26.1025, radius: 150};
// ~0.0009° latitude ≈ 100 m
const north = (m: number) => ({latitude: home.latitude + m / 111_195, longitude: home.longitude});

describe('zone alerts', () => {
  it('learns the starting side without an alert', () => {
    const r = zoneStep({}, north(0), [home]);
    expect(r.events).toEqual([]);
    expect(r.states).toEqual({h: true});
  });

  it('alerts once when leaving, once when coming back', () => {
    let s = zoneStep({}, north(0), [home]).states;
    let r = zoneStep(s, north(300), [home]);
    expect(r.events).toEqual([{zone: home, enter: false}]);
    s = r.states;
    r = zoneStep(s, north(400), [home]);
    expect(r.events).toEqual([]);
    r = zoneStep(r.states, north(50), [home]);
    expect(r.events).toEqual([{zone: home, enter: true}]);
  });

  it('does not flap on GPS jitter at the border', () => {
    let s = zoneStep({}, north(140), [home]).states; // inside
    for (const m of [160, 145, 180, 150, 150 + EXIT_MARGIN_M - 5]) {
      const r = zoneStep(s, north(m), [home]);
      expect(r.events).toEqual([]);
      s = r.states;
    }
  });

  it('ignores rough fixes', () => {
    const s = zoneStep({}, north(0), [home]).states;
    const r = zoneStep(s, {...north(1000), accuracy: 300}, [home]);
    expect(r.events).toEqual([]);
    expect(r.states).toBe(s);
  });

  it('forgets deleted zones and starts new ones silently', () => {
    const office: Zone = {...home, id: 'o', name: 'Birou', latitude: home.latitude + 0.05};
    let r = zoneStep({}, north(0), [home]);
    r = zoneStep(r.states, north(0), [office]);
    expect(r.events).toEqual([]);
    expect(r.states).toEqual({o: false});
  });

  it('validates new zones', () => {
    expect(makeZone('  Birou ', 44, 26, 200, 'x')).toEqual({id: 'x', name: 'Birou', latitude: 44, longitude: 26, radius: 200});
    expect(makeZone('   ', 44, 26, 200)).toBeNull();
    expect(makeZone('A', 44, 26, 10)).toBeNull();
    expect(Math.round(meters(north(0), north(100)))).toBe(100);
  });
});
