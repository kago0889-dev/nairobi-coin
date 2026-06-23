"use client";

type Slice = { label: string; value: number; color: string };

export default function DonutChart({ data, size = 200 }: { data: Slice[]; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total <= 0) {
    return <div className="flex h-48 items-center justify-center text-sm text-slate-500">No allocation yet.</div>;
  }
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const stroke = 26;
  const circ = 2 * Math.PI * (r - stroke / 2);
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${cx} ${cy})`}>
          {data.map((d, i) => {
            const frac = d.value / total;
            const dash = frac * circ;
            const el = (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r - stroke / 2}
                fill="none"
                stroke={d.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-offset}
              />
            );
            offset += dash;
            return el;
          })}
        </g>
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="13" fill="rgba(255,255,255,0.6)">
          Total
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">
          ${total.toLocaleString("en-US", { maximumFractionDigits: 0 })}
        </text>
      </svg>
      <div className="space-y-2">
        {data.map((d) => (
          <div key={d.label} className="flex items-center gap-2 text-sm">
            <span className="h-3 w-3 rounded-sm" style={{ background: d.color }} />
            <span className="text-slate-300">{d.label}</span>
            <span className="ml-auto tabular-nums text-slate-400">{((d.value / total) * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
