import {encodePolyline, decodePolyline} from '../services/directionsService';

test('polyline encode/decode round trip', () => {
  const points = [
    {latitude: 44.4268, longitude: 26.1025},
    {latitude: 44.4526, longitude: 26.0858},
  ];
  const decoded = decodePolyline(encodePolyline(points));
  expect(decoded).toHaveLength(2);
  expect(decoded[1].latitude).toBeCloseTo(44.4526, 4);
  expect(decoded[1].longitude).toBeCloseTo(26.0858, 4);
});
