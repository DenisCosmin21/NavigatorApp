// V3: links into the app, e.g. from the home-screen widget:
// navigator://place?lat=44.43&lng=26.10&name=Acas%C4%83
export type LinkedPlace = {latitude: number; longitude: number; name: string};

export function parsePlaceLink(url: string | null | undefined): LinkedPlace | null {
  const match = /^navigator:\/\/place\?(.*)$/.exec(url ?? '');
  if (!match) return null;
  const params: Record<string, string> = {};
  for (const pair of match[1].split('&')) {
    const [key, value = ''] = pair.split('=');
    try {
      params[key] = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      return null;
    }
  }
  const latitude = Number(params.lat);
  const longitude = Number(params.lng);
  if (!params.lat || !params.lng || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {latitude, longitude, name: (params.name || 'Loc salvat').slice(0, 120)};
}

type Place = {name: string; latitude: number; longitude: number};

/** What the widget shows: the car, then "Acasă", then other favorites (max 4). */
export function widgetPlaces(favorites: Place[], car: {latitude: number; longitude: number} | null) {
  const home = favorites.filter(f => /^acas[aă]/i.test(f.name.trim()));
  const rest = favorites.filter(f => !home.includes(f));
  const list: Array<Place & {label: string}> = [];
  if (car) list.push({name: 'Mașina mea', latitude: car.latitude, longitude: car.longitude, label: '🚗  Mașina mea'});
  for (const f of home) list.push({...f, label: '🏠  ' + f.name});
  for (const f of rest) list.push({...f, label: '★  ' + f.name});
  return list.slice(0, 4);
}
