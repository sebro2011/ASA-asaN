import {
  Body, EclipseKind, GeoMoon, GeoVector, InverseRefraction, KM_PER_AU, NextLunarEclipse,
  Observer, SearchAltitude, SearchLunarEclipse, type LunarEclipseInfo,
} from 'astronomy-engine';
import { skyPosition } from './tonight';

const minute = 60_000;

function eclipseEvent(info: LunarEclipseInfo) {
  const peak = info.peak.date.getTime();
  // Astronomy Engine reports half-durations in minutes, centred on maximum.
  const phases = [
    { name: 'penumbral', duration: info.sd_penum },
    { name: 'partial', duration: info.sd_partial },
    { name: 'total', duration: info.sd_total },
  ].filter(phase => phase.duration > 0).map(({ name, duration }) => ({
    name, start: peak - Math.round(duration * minute), end: peak + Math.round(duration * minute),
  }));
  const contacts = [
    ...phases.map(({ name, start }) => ({ name: name + 'Start', time: start })),
    { name: 'peak', time: peak },
    ...phases.map(({ name, end }) => ({ name: name + 'End', time: end })).reverse(),
  ];
  return { kind: info.kind, peak, phases, contacts, start: phases[0].start, end: phases[0].end };
}

export type LunarEvent = ReturnType<typeof eclipseEvent>;

export function lunarEvents(year: number) {
  const events: LunarEvent[] = [];
  let info = SearchLunarEclipse(new Date(Date.UTC(year - 2, 0, 1)));
  while (info.peak.date.getUTCFullYear() <= year + 8) {
    events.push(eclipseEvent(info));
    info = NextLunarEclipse(info.peak);
  }
  return events;
}

// In Sri Lanka the Moon can cross the horizon at most once during a lunar
// eclipse. Use the same apparent centre (with refraction) as the altitude readout.
export function observingWindow({ start, end }: LunarEvent, observer: Observer) {
  const upAtStart = skyPosition(Body.Moon, observer, start).altitude >= 0;
  const upAtEnd = skyPosition(Body.Moon, observer, end).altitude >= 0;
  if (upAtStart === upAtEnd) return upAtStart ? { start, end } : null;
  const crossing = SearchAltitude(Body.Moon, observer, upAtStart ? -1 : 1, new Date(start),
    (end - start) / 86_400_000, InverseRefraction('normal', 0));
  if (!crossing) return null;
  const time = crossing.date.getTime();
  return upAtStart ? { start, end: time } : { start: time, end };
}

export function localEvents(events: LunarEvent[], observer: Observer, now: number) {
  const upcoming = events.filter(event => event.end > now);
  const visible = upcoming.filter(event => (observingWindow(event, observer)?.end ?? -Infinity) > now);
  const preferred = visible.find(event => event.start <= now)
    ?? visible.find(event => event.kind === EclipseKind.Total && skyPosition(Body.Moon, observer, event.peak).altitude >= 0)
    ?? visible[0] ?? upcoming[0] ?? events[0];
  return {
    preferred, visible,
    hidden: upcoming.filter(event => !visible.includes(event)),
    past: events.filter(event => event.end <= now).reverse(),
  };
}

// Area of intersection between the unit Moon disc and the umbra, divided
// by the area of the Moon. The penumbra does not count as full shadow.
function umbralFraction(distance: number, radius: number) {
  if (distance >= radius + 1) return 0;
  if (distance <= radius - 1) return 1;
  const chord = (distance ** 2 + 1 - radius ** 2) / (2 * distance);
  const halfHeight = Math.sqrt(Math.max(0, 1 - chord ** 2));
  const moonSector = Math.atan2(halfHeight, chord);
  const shadowSector = radius ** 2 * Math.atan2(halfHeight, distance - chord);
  return (moonSector + shadowSector - distance * halfHeight) / Math.PI;
}

// Project the Earth's shadow onto a plane perpendicular to the Sun–Earth
// axis. Units are lunar radii, with celestial north up and west to the right.
// Radii follow Astronomy Engine's eclipse model, including 88 km of atmosphere.
export function lunarShadow(time: number) {
  const date = new Date(time);
  const sun = GeoVector(Body.Sun, date, true);
  const moon = GeoMoon(date);
  const distance = sun.Length();
  const ax = -sun.x / distance, ay = -sun.y / distance, az = -sun.z / distance;
  const equatorial = Math.hypot(ax, ay);
  const along = ax * moon.x + ay * moon.y + az * moon.z;
  const moonRadius = 1737.4;
  const scale = KM_PER_AU / moonRadius;
  const earth = (6371 + 88) / moonRadius;
  const solar = 695700 / moonRadius;
  const x = (moon.y * ax - moon.x * ay) / equatorial * scale;
  const y = (moon.z - along * az) / equatorial * scale;
  const umbra = earth - (solar - earth) * along / distance;
  return {
    x, y, umbra, fraction: umbralFraction(Math.hypot(x, y), umbra),
    penumbra: earth + (solar + earth) * along / distance,
  };
}
