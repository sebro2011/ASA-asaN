export function impactEnergy(diameterM: number, density: number, speedKmS: number) {
  const mass = (Math.PI / 6) * diameterM ** 3 * density;
  const joules = 0.5 * mass * (speedKmS * 1000) ** 2;
  return { mass, joules, mt: joules / 4.184e15 };
}

export function planet(
  massEarth: number,
  radiusEarth: number,
  au: number,
  albedo: number,
  luminosity: number,
) {
  return {
    g: (9.81 * massEarth) / radiusEarth ** 2,
    flux: (1361 * luminosity) / au ** 2,
    temperature: ((1361 * luminosity * (1 - albedo)) / (4 * 5.670374419e-8 * au ** 2)) ** 0.25,
  };
}

export function age(z: number, hubble: number, matter: number) {
  const lambda = 1 - matter;
  return (
    (((977.79222 / hubble) * 2) / (3 * Math.sqrt(lambda))) *
    Math.asinh(Math.sqrt(lambda / matter) / (1 + z) ** 1.5)
  );
}

export function circularSpeed(kpc: number, billions: number, core: number) {
  // Plummer sphere. G in kpc (km/s)^2 / solar mass.
  return Math.sqrt((4.30091e-6 * billions * 1e9 * kpc ** 2) / (kpc * kpc + core * core) ** 1.5);
}

export function binary(m1: number, m2: number, frequency: number, mpc: number) {
  const chirp = (m1 * m2) ** 0.6 / (m1 + m2) ** 0.2;
  const t = chirp * 4.92549095e-6;
  const strain = (4 * t ** (5 / 3) * (Math.PI * frequency) ** (2 / 3) * 299792458) / (mpc * 3.08567758e22);
  const seconds = (5 / 256) * t ** (-5 / 3) * (Math.PI * frequency) ** (-8 / 3);
  const cutoff = 1 / (6 ** 1.5 * Math.PI * (m1 + m2) * 4.92549095e-6);
  return { strain, seconds, chirp, cutoff };
}
export const approach = { range: 20, speed: 1, fuel: 12, time: 0 };
export function dock(s: typeof approach, impulse: number) {
  if (s.range <= 0 || s.time >= 60 || Math.abs(impulse) > s.fuel) return s;
  const speed = Math.round((s.speed + impulse * 0.1) * 10) / 10;
  return {
    range: Math.max(0, Math.round((s.range - speed * 2) * 10) / 10),
    speed,
    fuel: s.fuel - Math.abs(impulse),
    time: s.time + 2,
  };
}

/** Equal launch and landing heights, locally uniform gravity, no drag. */
export function jump(speed: number, degrees: number, gravity: number) {
  if (![speed, degrees, gravity].every(Number.isFinite) || speed < 0 || degrees < 0 || degrees > 90 || gravity <= 0) {
    throw new RangeError('Invalid projectile parameters');
  }
  const angle = degrees * Math.PI / 180;
  const vx = speed * Math.cos(angle);
  const vy = speed * Math.sin(angle);
  const time = 2 * vy / gravity;
  return {
    time, range: vx * time, height: vy ** 2 / (2 * gravity),
    position(seconds: number) {
      const t = Math.max(0, Math.min(seconds, time));
      return [vx * t, Math.max(0, vy * t - gravity * t ** 2 / 2)];
    }
  };
}
