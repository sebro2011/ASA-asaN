import { Body, Equator, Horizon, Observer, SearchAltitude, SearchRiseSet } from 'astronomy-engine';
import { SRI_LANKA_PLACES } from '../../lib/earth/geocode';
import type { Target } from './sky';

export const skyCities = SRI_LANKA_PLACES.filter(({ name }) =>
  ['Colombo', 'Kandy', 'Jaffna', 'Galle'].includes(name),
);
const bodies = [Body.Moon, Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn] as const;
type SkyBody = (typeof bodies)[number];
type City = (typeof skyCities)[number];
const minute = 60_000;
const civilTwilight = -6;
const minimumAltitude = 10;
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function compassPoint(azimuth: number) {
  return directions[Math.round(azimuth / 45) % 8];
}

export function sriLankaDate(time: number) {
  // Sri Lanka observes UTC+05:30 year-round, regardless of the device's zone.
  return new Date(time + 330 * minute).toISOString().slice(0, 10);
}

export function skyPosition(body: SkyBody, observer: Observer, time: number) {
  const date = new Date(time);
  const position = Equator(body, date, observer, true, true);
  const { altitude, azimuth } = Horizon(date, observer, position.ra, position.dec, 'normal');
  return { time, altitude, azimuth };
}

type Sample = ReturnType<typeof skyPosition>;
export interface SkyTarget {
  body: SkyBody;
  best: Sample;
  samples: Sample[];
}

export function tonight(city: City, now: number) {
  const observer = new Observer(city.latitude, city.longitude, 0);
  // The same observing night continues after local midnight until civil dawn.
  const lastDawn = SearchAltitude(Body.Sun, observer, 1, new Date(now), -2, civilTwilight);
  const dusk = lastDawn && SearchAltitude(Body.Sun, observer, -1, lastDawn, 1, civilTwilight);
  const dawn = dusk && SearchAltitude(Body.Sun, observer, 1, dusk, 1, civilTwilight);
  if (!dusk || !dawn) return null;

  // Pair the first moonset after dusk with its preceding rise, even if the
  // Moon was already up in the afternoon or only rises after midnight.
  const moonset = SearchRiseSet(Body.Moon, observer, -1, dusk, 2);
  const moonrise = moonset && SearchRiseSet(Body.Moon, observer, 1, moonset, -2);
  const start = Math.ceil(dusk.date.getTime() / minute) * minute;
  const end = Math.floor(dawn.date.getTime() / minute) * minute;
  const current = Math.floor(now / minute) * minute;
  const times = [];
  for (let time = start; time < end; time += 10 * minute) times.push(time);
  times.push(end);
  if (current > start && current < end && !times.includes(current)) {
    times.push(current);
    times.sort((a, b) => a - b);
  }

  const targets: SkyTarget[] = [];
  for (const body of bodies) {
    const samples = times.map(time => skyPosition(body, observer, time));
    const remaining = samples.filter(sample => sample.time >= current && sample.altitude >= minimumAltitude);
    if (!remaining.length) continue;
    const best = remaining.reduce((a, b) => a.altitude >= b.altitude ? a : b);
    targets.push({ body, best, samples });
  }
  targets.sort((a, b) => a.best.time - b.best.time || b.best.altitude - a.best.altitude);
  return { start, end, moonrise: moonrise?.date, moonset: moonset?.date, targets };
}

export function telescopeHref(city: City, target: SkyTarget) {
  const params = new URLSearchParams({
    city: city.name,
    body: target.body,
    at: new Date(target.best.time).toISOString(),
  });
  return '/explore/labs?' + params + '#telescope';
}

// The survey finder uses J2000 coordinates. The planner separately follows
// the moving object using equatorial coordinates of date at each sample.
export function telescopePointing(search: string) {
  const params = new URLSearchParams(search);
  const city = skyCities.find(item => item.name === params.get('city'));
  const body = bodies.find(item => item === params.get('body'));
  const date = new Date(params.get('at') ?? '');
  if (!city || !body || !(date.getUTCFullYear() >= 1900 && date.getUTCFullYear() <= 2100)) return null;
  const observer = new Observer(city.latitude, city.longitude, 0);
  const { ra, dec } = Equator(body, date, observer, false, true);
  const target: Target = { name: body, ra: ra * 15, dec };
  return { target, body, city, date };
}
