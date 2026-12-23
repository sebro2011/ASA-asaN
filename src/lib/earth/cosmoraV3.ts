// Forward pass for COSMORA_AI_v3/src/cosmora_v3/{features,nn}.py.
// Keep the 12 successive feature rows in calendar order. Never fill missing observations.
import type { PowerMonthlyRow } from './types';

export type City = 'colombo' | 'kandy' | 'jaffna';
export type Target = 'temp' | 'rain';
type Matrix = number[][];
interface Network<T> { mean: number; scale: number; weights: T }
type Recurrent = Network<{ W: Matrix; U: Matrix; b: number[]; Wy: Matrix; by: number[] }>;
type Dense = Network<{ W0: Matrix; b0: number[]; W1: Matrix; b1: number[]; W2: Matrix; b2: number[] }>;
export interface CityModel {
  city: string; lat: number; lon: number; seed: number; url: string; retrieved: string;
  history: Matrix;
  scaler: { mean: number[]; scale: number[] };
  models: Record<Target, {
    members: { gru: Recurrent; lstm: Recurrent; mlp: Dense };
    baseline: number[];
    replay: number[];
  }>;
}

export async function loadCity(city: City): Promise<CityModel> {
  const loaders = {
    colombo: () => import('./models/colombo.json'),
    kandy: () => import('./models/kandy.json'),
    jaffna: () => import('./models/jaffna.json')
  };
  return (await loaders[city]()).default;
}

const average = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const relu = (x: number) => Math.max(0, x);

function affine(input: number[], w: Matrix, bias: number[]) {
  const output = bias.slice();
  for (let i = 0; i < input.length; i++) {
    for (let j = 0; j < output.length; j++) output[j] += input[i] * w[i][j];
  }
  return output;
}

function recurrent(rows: Matrix, net: Recurrent, cell: 'gru' | 'lstm') {
  const { W, U, b, Wy, by } = net.weights;
  const n = Wy.length;
  let h = new Array<number>(n).fill(0);
  const c = h.slice();
  for (const row of rows) {
    const x = affine(row, W, b);
    const gates = affine(h, U, x);
    if (cell === 'gru') {
      const reset = h.map((v, j) => v * sigmoid(gates[j + n]));
      const candidate = affine(reset, U, x);
      h = h.map((v, j) => {
        const z = sigmoid(gates[j]);
        return (1 - z) * Math.tanh(candidate[j + 2 * n]) + z * v;
      });
    } else {
      h = h.map((_, j) => {
        c[j] = sigmoid(gates[j + n]) * c[j] + sigmoid(gates[j]) * Math.tanh(gates[j + 3 * n]);
        return sigmoid(gates[j + 2 * n]) * Math.tanh(c[j]);
      });
    }
  }
  return net.mean + net.scale * affine(h, Wy, by)[0];
}

function dense(row: number[], net: Dense) {
  const { W0, b0, W1, b1, W2, b2 } = net.weights;
  const first = affine(row, W0, b0).map(relu);
  const second = affine(first, W1, b1).map(relu);
  return net.mean + net.scale * affine(second, W2, b2)[0];
}

// Month index zero is January 2000, the fixed epoch of the training code.
export function monthKey(index: number) {
  return new Date(Date.UTC(2000, index, 1)).toISOString().slice(0, 7);
}
export function latestHistory(rows: PowerMonthlyRow[], now = new Date()) {
  const current = (now.getUTCFullYear() - 2000) * 12 + now.getUTCMonth();
  const months = new Map(rows.map(row => [row.date, row.values]));
  // POWER can lag publication. Label the actual target, never use a partial current month.
  for (let end = current; end >= current - 3; end--) {
    const values = months.get(monthKey(end - 1));
    if (values?.T2M == null || values.PRECTOTCORR == null) continue;
    const history: Matrix = [];
    for (let i = end - 23; i < end; i++) {
      const v = months.get(monthKey(i));
      if (v?.T2M == null || v.PRECTOTCORR == null) return null;
      history.push([v.T2M, v.PRECTOTCORR]);
    }
    return { end, history };
  }
  return null;
}

export function predict(model: CityModel, target: Target, history: Matrix, end: number) {
  if (history.length !== 23 || history.some(([t, r]) =>
    !Number.isFinite(t) || t < -90 || t > 65 || !Number.isFinite(r) || r < 0)) {
    throw new Error('Invalid POWER window');
  }
  const rows = Array.from({ length: 12 }, (_, i) => {
    const features: number[] = [];
    for (const column of [0, 1]) {
      const series = history.slice(i, i + 12).map(row => row[column]);
      for (const lag of [1, 2, 3, 6, 12]) features.push(series[12 - lag]);
      for (const size of [3, 6, 12]) {
        const sample = series.slice(-size);
        const mean = average(sample);
        const sd = Math.sqrt(sample.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (size - 1));
        features.push(mean, sd);
      }
    }
    const month = end - 11 + i;
    const angle = 2 * Math.PI * (month % 12 + 1) / 12;
    features.push(Math.sin(angle), Math.cos(angle), month / 120);
    return features.map((x, j) => (x - model.scaler.mean[j]) / model.scaler.scale[j]);
  });
  const { gru, lstm, mlp } = model.models[target].members;
  const members = [recurrent(rows, gru, 'gru'), recurrent(rows, lstm, 'lstm'), dense(rows[11], mlp)];
  const value = average(members);
  if (!Number.isFinite(value)) throw new Error('Unusable prediction');
  return { members, value, baseline: model.models[target].baseline[end % 12] };
}

export function replayScores(model: CityModel, target: Target) {
  const { replay, baseline } = model.models[target];
  const actual = model.history.slice(24).map(row => row[target === 'temp' ? 0 : 1]);
  const mae = (predictions: number[]) => average(actual.map((v, i) => Math.abs(v - predictions[i % predictions.length])));
  return { actual, replay, modelError: mae(replay), seasonalError: mae(baseline) };
}
