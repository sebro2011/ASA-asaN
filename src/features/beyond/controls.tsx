import { useId, useState, type ReactNode } from 'react';

export function download(filename: string, data: string, type = 'text/plain') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export const fmt = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(5)).toString() : '—');

export function Field({
  label,
  value,
  set,
  min,
  max,
  step = 'any',
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min: number;
  max: number;
  step?: number | 'any';
}) {
  // Preserve intermediate input like a minus sign or an incomplete exponent.
  const [draft, edit] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        type="number"
        value={draft ?? value}
        min={min}
        max={max}
        step={step}
        required
        onChange={(e) => {
          edit(e.target.value);
          if (e.target.validity.valid) set(e.target.valueAsNumber);
        }}
        onBlur={() => edit(null)}
      />
    </label>
  );
}

export function Range({
  label,
  value,
  set,
  min,
  max,
  step = 1,
  unit = '',
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  return (
    <label>
      <span className="bx-row">
        {label}
        <output>
          {fmt(value)} {unit}
        </output>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}

export function Stat({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="bx-stat">
      <small>{name}</small>
      <strong>{children}</strong>
    </div>
  );
}

export function Plot({
  data,
  label,
  cursor,
  compare,
  times,
  otherTimes,
}: {
  data: number[];
  label: string;
  cursor?: number;
  compare?: number[];
  times?: number[];
  otherTimes?: number[];
}) {
  const id = useId();
  const all = data.concat(compare ?? []);
  const min = Math.min(...all),
    max = Math.max(...all);
  const end = Math.max(times?.at(-1) ?? 0, otherTimes?.at(-1) ?? 0);
  const x = (i: number, n: number, t?: number[]) => 600 * (t && end ? t[i] / end : i / Math.max(1, n - 1));
  const line = (a: number[], t?: number[]) =>
    a
      .map((v, i) => [x(i, a.length, t), max === min ? 50 : 96 - (92 * (v - min)) / (max - min)].join(','))
      .join(' ');
  return (
    <figure className="bx-plot">
      <figcaption className="bx-row">
        {label}{' '}
        <output>
          {fmt(min)} – {fmt(max)}
        </output>
      </figcaption>
      <svg
        viewBox="0 0 600 102"
        preserveAspectRatio="none"
        role="img"
        aria-label={label + ', range ' + fmt(min) + ' to ' + fmt(max)}
      >
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".25" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 4H600M0 50H600M0 96H600" stroke="currentColor" opacity=".18" strokeDasharray="4 4" />
        <polygon
          fill={'url(#' + id + ')'}
          points={'0,102 ' + line(data, times) + ' ' + x(data.length - 1, data.length, times) + ',102'}
        />
        <polyline points={line(data, times)} fill="none" stroke="currentColor" strokeWidth="2" />
        {compare && (
          <polyline
            points={line(compare, otherTimes)}
            fill="none"
            stroke="#ed9951"
            strokeWidth="2"
            strokeDasharray="5 3"
          />
        )}
        {cursor != null && <path stroke="currentColor" d={'M' + x(cursor, data.length, times) + ' 0v102'} />}
      </svg>
    </figure>
  );
}

export function Panel({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="bx-panel">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
