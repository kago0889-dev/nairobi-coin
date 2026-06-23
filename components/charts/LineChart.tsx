"use client";

type Point = { label?: string; value: number };

export default function LineChart({
  data,
  height = 240,
  color = "#f0b90b",
  fill = true,
  showAxis = true,
  valuePrefix = "$",
}: {
  data: Point[];
  height?: number;
  color?: string;
  fill?: boolean;
  showAxis?: boolean;
  valuePrefix?: string;
}) {
  if (!data || data.length < 2) {
    return <div className="flex h-40 items-center justify-center text-sm text-slate-500">Not enough data yet.</div>;
  }
  const W = 800;
  const H = height;
  const pad = { l: showAxis ? 56 : 6, r: 10, t: 12, b: showAxis ? 26 : 6 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;

  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const niceMin = min - range * 0.08;
  const niceMax = max + range * 0.08;
  const span = niceMax - niceMin || 1;

  const x = (i: number) => pad.l + (i / (data.length - 1)) * innerW;
  const y = (v: number) => pad.t + innerH - ((v - niceMin) / span) * innerH;

  const line = data.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = `${pad.l},${pad.t + innerH} ${line} ${pad.l + innerW},${pad.t + innerH}`;
  const id = `lc-${Math.random().toString(36).slice(2)}`;
  const up = data[data.length - 1].value >= data[0].value;
  const stroke = color === "auto" ? (up ? "#22c55e" : "#ef4444") : color;

  const gridLines = 4;
  const fmt = (v: number) =>
    valuePrefix + (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v.toFixed(2));

  const labelEvery = Math.ceil(data.length / 6);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      {showAxis &&
        Array.from({ length: gridLines + 1 }).map((_, i) => {
          const gy = pad.t + (i / gridLines) * innerH;
          const gv = niceMax - (i / gridLines) * span;
          return (
            <g key={i}>
              <line x1={pad.l} y1={gy} x2={pad.l + innerW} y2={gy} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
              <text x={pad.l - 8} y={gy + 3} textAnchor="end" fontSize="10" fill="rgba(255,255,255,0.4)">
                {fmt(gv)}
              </text>
            </g>
          );
        })}
      {fill && <polygon points={area} fill={`url(#${id})`} />}
      <polyline points={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {showAxis &&
        data.map((d, i) =>
          i % labelEvery === 0 && d.label ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="rgba(255,255,255,0.4)">
              {d.label}
            </text>
          ) : null
        )}
    </svg>
  );
}
