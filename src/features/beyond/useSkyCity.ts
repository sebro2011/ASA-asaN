import { useState } from 'react';
import { skyCities } from './tonight';

const cityKey = 'cosmora_sky_city';

function initialCity() {
  try {
    const name = localStorage.getItem(cityKey);
    return skyCities.find(city => city.name === name) ?? skyCities[0];
  } catch {
    return skyCities[0];
  }
}

export function useSkyCity() {
  const [city, setCity] = useState(initialCity);
  function chooseCity(name: string) {
    const next = skyCities.find(item => item.name === name);
    if (!next) return;
    setCity(next);
    try { localStorage.setItem(cityKey, next.name); } catch { /* Keep the in-memory selection. */ }
  }
  return [city, chooseCity] as const;
}
