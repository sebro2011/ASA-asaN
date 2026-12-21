// Deliberately hypothetical four-person resource model. Units per Martian sol.
export const modules = {
  Habitat: { cost: 4, power: 3, color: '#ede4d1', effect: 'Shelter +4 and 12 kWh storage' },
  Solar: { cost: 2, power: 0, color: '#6485bc', effect: 'Generate up to 18 kWh' },
  Extractor: { cost: 3, power: 4, color: '#7ab9c7', effect: 'Extract 18 kg of ice water' },
  Oxygen: { cost: 3, power: 5, color: '#fa9e55', effect: 'Split 5.625 kg water for 5 kg O₂' },
  Farm: { cost: 4, power: 4, color: '#90c79f', effect: 'Use 3 kg water for 4 food units' },
  Shield: { cost: 3, power: 0, color: '#bba68f', effect: 'Halve remaining radiation dose' },
} as const;
export type Module = keyof typeof modules;
export interface Base {
  sites: (Module | null)[];
  sol: number;
  parts: number;
  energy: number;
  oxygen: number;
  water: number;
  food: number;
  dose: number;
  health: number;
}
export function landing(): Base {
  const sites = Array<Module | null>(25).fill(null);
  sites[12] = 'Habitat';
  sites[11] = 'Solar';
  return { sites, sol: 0, parts: 17, energy: 12, oxygen: 14, water: 40, food: 16, dose: 0, health: 100 };
}
export function build(s: Base, index: number, name: Module): Base {
  if (
    !Number.isInteger(index) ||
    s.sites[index] !== null ||
    !Object.hasOwn(modules, name) ||
    !s.health ||
    s.parts < modules[name].cost
  )
    return s;
  const sites = [...s.sites];
  sites[index] = name;
  return { ...s, sites, parts: s.parts - modules[name].cost };
}
export function forecast(s: Base) {
  const count = (m: Module) => s.sites.filter((x) => x === m).length;
  const sol = s.sol + 1,
    storm = sol % 9 === 0 || sol % 9 === 8,
    flare = sol % 12 === 0;
  const demand = s.sites.reduce((v, m) => v + (m ? modules[m].power : 0), 0);
  const available = s.energy + count('Solar') * 18 * (storm ? 0.25 : 1);
  const power = demand ? Math.min(1, available / demand) : 0;
  const supply = s.water + 18 * count('Extractor') * power;
  const oxygenMade = Math.min(5 * count('Oxygen') * power, supply / 1.125);
  const after = supply - oxygenMade * 1.125;
  const grown = Math.min(4 * count('Farm') * power, after / 0.75);
  const radiation = (flare ? 8 : 0.6) * 0.5 ** count('Shield');
  return {
    storm,
    flare,
    demand,
    available,
    power,
    radiation,
    energy: Math.min(12 * count('Habitat'), Math.max(0, available - demand)),
    oxygen: s.oxygen + oxygenMade - 3.36,
    water: after - grown * 0.75 - 8,
    food: s.food + grown - 4,
  };
}
export function advance(s: Base): Base {
  if (s.health <= 0) return s;
  const f = forecast(s);
  const shortages = [f.oxygen, f.water, f.food].filter((x) => x < 0).length;
  const penalty = shortages * 18 + 12 * (1 - f.power) + f.radiation * 1.5;
  return {
    ...s,
    sol: s.sol + 1,
    parts: s.parts + 1,
    health: Math.max(0, s.health - penalty),
    dose: s.dose + f.radiation,
    energy: f.energy,
    water: Math.max(0, f.water),
    food: Math.max(0, f.food),
    oxygen: Math.max(0, f.oxygen),
  };
}
export function objectives(s: Base) {
  return [
    [
      'Close the water and oxygen loop',
      s.sites.includes('Oxygen') &&
        s.sites.includes('Extractor') &&
        forecast(s).oxygen >= s.oxygen &&
        forecast(s).water >= s.water,
    ],
    ['Grow a full daily ration', forecast(s).food >= s.food],
    [
      'Reach sol 12 with shielding and 70 health',
      s.sol >= 12 && s.sites.includes('Shield') && s.health >= 70,
    ],
  ] as const;
}
