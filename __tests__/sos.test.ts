import {cleanPhone, sosMessage} from '../components/social/sos';

test('cleanPhone keeps digits and a leading plus', () => {
  expect(cleanPhone('0700 000 000')).toBe('0700000000');
  expect(cleanPhone('+40 (712) 345-678')).toBe('+40712345678');
  expect(cleanPhone('12+34')).toBeNull();
  expect(cleanPhone('abc')).toBeNull();
});

test('sosMessage has a map link and fits one plain SMS', () => {
  const text = sosMessage({latitude: 44.4268, longitude: 26.1025}, true);
  expect(text).toContain('https://maps.google.com/?q=44.42680,26.10250');
  expect(/^[\x20-\x7E]*$/.test(text)).toBe(true);
  expect(text.length).toBeLessThanOrEqual(160);
  expect(sosMessage(null, false)).toBe('SOS! Am nevoie de ajutor.');
});
