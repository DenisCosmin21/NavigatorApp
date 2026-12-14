import {parsePlaceLink, widgetPlaces} from '../components/map/deepLink';

test('parsePlaceLink reads the widget link', () => {
  expect(parsePlaceLink('navigator://place?lat=44.43&lng=26.1&name=Acas%C4%83')).toEqual({
    latitude: 44.43,
    longitude: 26.1,
    name: 'Acasă',
  });
  expect(parsePlaceLink('navigator://place?lat=91&lng=1')).toBeNull();
  expect(parsePlaceLink('navigator://place?lat=abc&lng=1')).toBeNull();
  expect(parsePlaceLink('https://example.com')).toBeNull();
  expect(parsePlaceLink(null)).toBeNull();
});

test('widgetPlaces puts the car and home first, max four', () => {
  const p = (name: string) => ({name, latitude: 1, longitude: 2});
  const list = widgetPlaces([p('Sala'), p('Acasa'), p('Birou'), p('Mama'), p('Bunica')], {latitude: 3, longitude: 4});
  expect(list.map(x => x.name)).toEqual(['Mașina mea', 'Acasa', 'Sala', 'Birou']);
});
