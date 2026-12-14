import {aheadPath, decodePath, extendTrail, MAX_PATH_POINTS, MAX_TRAIL_POINTS} from '../components/map/pathMath';

// A straight route north, one point every ~111 m.
const route = Array.from({length: 20}, (_, i) => [44.4 + i * 0.001, 26.1]);

describe('friend path', () => {
  it('publishes only what is still ahead, starting where they are', () => {
    const points = decodePath(aheadPath(route, {latitude: 44.4055, longitude: 26.1}));
    expect(points[0]).toEqual({latitude: 44.4055, longitude: 26.1});
    expect(points[1].latitude).toBeCloseTo(44.406, 5);
    expect(points[points.length - 1].latitude).toBeCloseTo(44.419, 5);
    expect(points.length).toBe(15);
  });

  it('gives no path off route or without a route', () => {
    expect(aheadPath(route, {latitude: 44.41, longitude: 26.11})).toBeNull();
    expect(aheadPath(null, {latitude: 44.4, longitude: 26.1})).toBeNull();
    expect(aheadPath([[44.4, 26.1]], {latitude: 44.4, longitude: 26.1})).toBeNull();
  });

  it('stays small on long routes and keeps the end', () => {
    const long = Array.from({length: 5000}, (_, i) => [44 + i * 0.0001, 26]);
    const text = aheadPath(long, {latitude: 44, longitude: 26})!;
    expect(text.length).toBeLessThanOrEqual(4000);
    const points = decodePath(text);
    expect(points.length).toBeLessThanOrEqual(MAX_PATH_POINTS + 1);
    expect(points[points.length - 1].latitude).toBeCloseTo(44.4999, 4);
  });

  it('ignores malformed paths', () => {
    expect(decodePath('44.1,26.1;x,y;95,10;44.2,26.2')).toEqual([
      {latitude: 44.1, longitude: 26.1},
      {latitude: 44.2, longitude: 26.2},
    ]);
    expect(decodePath(42)).toEqual([]);
  });

  it('trail keeps real moves only, and a bounded length', () => {
    let trail = extendTrail([], {latitude: 44, longitude: 26});
    expect(extendTrail(trail, {latitude: 44.00005, longitude: 26})).toBe(trail);
    trail = extendTrail(trail, {latitude: 44.001, longitude: 26});
    expect(trail).toHaveLength(2);
    for (let i = 0; i < 400; i++) trail = extendTrail(trail, {latitude: 44.002 + i * 0.001, longitude: 26});
    expect(trail).toHaveLength(MAX_TRAIL_POINTS);
  });
});
