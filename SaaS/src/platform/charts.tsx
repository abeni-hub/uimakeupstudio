import { useId } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
}

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const unit = max / pow;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
  return nice * pow;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function labelForMonth(m: string): string {
  const d = new Date(m + 'T00:00:00');
  return MONTH_SHORT[d.getMonth()];
}

/** Smooth area+line chart with hover tooltips. */
export function AreaChart({
  data,
  color,
  format,
  height = 220,
}: {
  data: ChartPoint[];
  color: string;
  format?: (v: number) => string;
  height?: number;
}) {
  const gid = useId().replace(/[:]/g, '');
  const W = 600;
  const H = height;
  const PAD_L = 8;
  const PAD_B = 24;
  const PAD_T = 12;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const step = data.length > 1 ? (W - PAD_L * 2) / (data.length - 1) : 0;
  const pts = data.map((d, i) => ({
    x: PAD_L + i * step,
    y: PAD_T + (1 - d.value / max) * (H - PAD_T - PAD_B),
    ...d,
  }));

  const path = pts
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = pts[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(' ');
  const area = `${path} L ${pts[pts.length - 1]?.x ?? PAD_L} ${H - PAD_B} L ${PAD_L} ${H - PAD_B} Z`;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }}>
        <defs>
          <linearGradient id={`g-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.18" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={PAD_L}
            x2={W - PAD_L}
            y1={PAD_T + (1 - f) * (H - PAD_T - PAD_B)}
            y2={PAD_T + (1 - f) * (H - PAD_T - PAD_B)}
            stroke="#e5e7eb"
            strokeDasharray="4 4"
          />
        ))}
        <path d={area} fill={`url(#g-${gid})`} />
        <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={i} className="group">
            <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
            <circle
              cx={p.x}
              cy={p.y}
              r="4"
              fill="white"
              stroke={color}
              strokeWidth="2"
              className="opacity-0 transition-opacity group-hover:opacity-100"
            />
            <text x={p.x} y={H - 6} textAnchor="middle" className="fill-gray-400" fontSize="11">
              {p.label}
            </text>
            <title>{`${p.label}: ${format ? format(p.value) : p.value}`}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Simple horizontal bar list with animated widths. */
export function BarList({
  data,
  color,
  format,
}: {
  data: ChartPoint[];
  color: string;
  format?: (v: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No data for this period.</p>;
  }
  return (
    <div className="space-y-3">
      {data.map((d) => (
        <div key={d.label}>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-medium text-gray-700">{d.label}</span>
            <span className="text-gray-500">{format ? format(d.value) : d.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(d.value / max) * 100}%`, backgroundColor: color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Donut chart for plan distribution. */
export function DonutChart({
  data,
  colors,
  format,
}: {
  data: ChartPoint[];
  colors: string[];
  format?: (v: number) => string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No data for this period.</p>;
  }
  const R = 60;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <svg viewBox="0 0 160 160" className="h-40 w-40 -rotate-90">
        {data.map((d, i) => {
          const frac = d.value / total;
          const dash = frac * C;
          const el = (
            <circle
              key={d.label}
              cx="80"
              cy="80"
              r={R}
              fill="none"
              stroke={colors[i % colors.length]}
              strokeWidth="18"
              strokeDasharray={`${dash} ${C - dash}`}
              strokeDashoffset={-offset}
            >
              <title>{`${d.label}: ${format ? format(d.value) : d.value}`}</title>
            </circle>
          );
          offset += dash;
          return el;
        })}
      </svg>
      <div className="space-y-2">
        {data.map((d, i) => (
          <div key={d.label} className="flex items-center gap-2 text-sm">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: colors[i % colors.length] }} />
            <span className="text-gray-700">{d.label}</span>
            <span className="ml-auto pl-4 font-medium text-gray-900">
              {format ? format(d.value) : d.value}
              <span className="ml-1 text-xs font-normal text-gray-400">
                ({Math.round((d.value / total) * 100)}%)
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export { labelForMonth };
