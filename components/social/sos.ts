// V3: SOS helpers (pure, unit-tested in __tests__/sos.test.ts).

/** Keeps digits and a leading "+"; null if it doesn't look like a phone number. */
export function cleanPhone(raw: string): string | null {
  const value = raw.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return /^\+?\d{6,15}$/.test(value) ? value : null;
}

/** Plain ASCII on purpose: with diacritics the SMS needs two parts instead of one. */
export function sosMessage(location: {latitude: number; longitude: number} | null, live: boolean) {
  const where = location
    ? ` Sunt aici: https://maps.google.com/?q=${location.latitude.toFixed(5)},${location.longitude.toFixed(5)}`
    : '';
  return `SOS! Am nevoie de ajutor.${where}${live ? ' Prietenii din Navigator imi vad locatia live.' : ''}`;
}
