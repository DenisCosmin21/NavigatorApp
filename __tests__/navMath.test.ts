import {parseSteps} from '../services/directionsService';
import {distanceText, maneuverIcon, navStep, prepareRoute} from '../components/map/navMath';

// North 1 km (11 points, ~100 m apart), then east 500 m.
const north = Array.from({length: 11}, (_, i) => ({latitude: 44.4 + i * 0.0009, longitude: 26.1}));
const east = Array.from({length: 5}, (_, i) => ({latitude: 44.409, longitude: 26.1 + (i + 1) * 0.00126}));
const route = {
  coordinates: [...north, ...east],
  distanceMeters: 1500,
  durationSeconds: 300,
  steps: [
    {instruction: 'Mergi spre nord', maneuver: 'DEPART', distanceMeters: 1000, start: north[0]},
    {instruction: 'Virează la dreapta pe Bd. Unirii', maneuver: 'TURN_RIGHT', distanceMeters: 500, start: north[10]},
  ],
};
const nav = prepareRoute(route)!;

describe('in-app navigation', () => {
  it('shows the next turn and what is left', () => {
    const info = navStep(nav, {latitude: 44.4045, longitude: 26.1}); // half way north
    expect(info.next?.instruction).toBe('Virează la dreapta pe Bd. Unirii');
    expect(info.next?.inMeters).toBeGreaterThan(480);
    expect(info.next?.inMeters).toBeLessThan(520);
    expect(info.remainingMeters).toBeGreaterThan(980);
    expect(info.remainingSeconds).toBeGreaterThan(190);
    expect(info.off).toBeLessThan(1);
    expect(Math.round(info.bearing)).toBe(0);
    expect(info.arrived).toBe(false);
  });

  it('after the turn: no more turns, heading east', () => {
    const info = navStep(nav, {latitude: 44.409, longitude: 26.1025}, 10);
    expect(info.next).toBeNull();
    expect(Math.round(info.bearing)).toBe(90);
  });

  it('notices leaving the route and arriving', () => {
    expect(navStep(nav, {latitude: 44.4045, longitude: 26.11}).off).toBeGreaterThan(500);
    expect(navStep(nav, {latitude: 44.409, longitude: 26.1063}, 14).arrived).toBe(true);
  });

  it('the line ahead starts where I am', () => {
    const here = {latitude: 44.4045, longitude: 26.1};
    const info = navStep(nav, here);
    expect(info.ahead[0].latitude).toBeCloseTo(here.latitude, 6);
    expect(info.ahead[info.ahead.length - 1]).toEqual(east[4]);
  });

  it('formats distances and maps maneuvers', () => {
    expect(distanceText(287)).toBe('290 m');
    expect(distanceText(1234)).toBe('1,2 km');
    expect(distanceText(15400)).toBe('15 km');
    expect(maneuverIcon('TURN_LEFT')).toBe('arrow-left-top');
    expect(maneuverIcon('SOMETHING_NEW')).toBe('arrow-up');
  });

  it('reads the API steps, skipping broken ones', () => {
    const steps = parseSteps([
      {steps: [
        {distanceMeters: 100, startLocation: {latLng: {latitude: 44, longitude: 26}}, navigationInstruction: {maneuver: 'TURN_LEFT', instructions: 'Virează la stânga\npe Str. X'}},
        {distanceMeters: 50, startLocation: {}},
      ]},
    ]);
    expect(steps).toEqual([{instruction: 'Virează la stânga pe Str. X', maneuver: 'TURN_LEFT', distanceMeters: 100, start: {latitude: 44, longitude: 26}}]);
  });
});
