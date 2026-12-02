import { money } from "@/lib/money";

export type Point = { label: string; value: number; secondary?: number };

/** Smooth-ish area chart with target overlay, drawn as plain SVG (no client JS). */
export function AreaChart({
  data,
  currency,
  target,
  height = 190,
  format = "compact",
}: {
  data: Point[];
  currency: string;
  target?: number;
  height?: number;
  format?: "compact" | "full";
}) {
  const width = 720;
  const padX = 8;
  const padTop = 14;
  const padBottom = 24;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const max = Math.max(...data.map((d) => d.value), target ?? 0, 1) * 1.15;
  const step = data.length > 1 ? innerW / (data.length - 1) : innerW;

  const points = data.map((d, i) => ({
    x: padX + i * step,
    y: padTop + innerH - (d.value / max) * innerH,
    ...d,
  }));

  const line = points
    .map((p, i) => {
      if (i === 0) return `M${p.x},${p.y}`;
      const prev = points[i - 1];
      const cx = (prev.x + p.x) / 2;
      return `C${cx},${prev.y} ${cx},${p.y} ${p.x},${p.y}`;
    })
    .join(" ");

  const area = `${line} L${points[points.length - 1]?.x ?? padX},${padTop + innerH} L${points[0]?.x ?? padX},${padTop + innerH} Z`;
  const targetY = target ? padTop + innerH - (target / max) * innerH : null;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Revenue trend">
        <defs>
          <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.30" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={padX}
            x2={width - padX}
            y1={padTop + innerH * t}
            y2={padTop + innerH * t}
            stroke="var(--border)"
            strokeDasharray={t === 1 ? "0" : "3 6"}
          />
        ))}
        {targetY !== null && (
          <line
            x1={padX}
            x2={width - padX}
            y1={targetY}
            y2={targetY}
            stroke="var(--info)"
            strokeWidth="1.2"
            strokeDasharray="5 5"
            opacity="0.75"
          />
        )}
        <path d={area} fill="url(#area-fill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
        {points.map((p) => (
          <circle key={p.label} cx={p.x} cy={p.y} r="2.4" fill="var(--accent)" opacity="0.9" />
        ))}
        {points.map((p, i) => (
          <text
            key={`l-${p.label}`}
            x={p.x}
            y={height - 6}
            textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
            fontSize="10"
            fill="var(--faint)"
          >
            {p.label}
          </text>
        ))}
        {targetY !== null && (
          <text x={width - padX} y={targetY - 5} textAnchor="end" fontSize="9.5" fill="var(--info)">
            target {money(target!, currency, { compact: format === "compact" })}
          </text>
        )}
      </svg>
    </div>
  );
}

export function BarChart({
  data,
  height = 160,
  currency,
}: {
  data: { label: string; value: number }[];
  height?: number;
  currency?: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d) => (
        <div key={d.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="numeric text-[10px] text-[var(--faint)] opacity-0 transition group-hover:opacity-100">
            {currency ? money(d.value, currency, { compact: true }) : d.value}
          </span>
          <div
            className="w-full rounded-t-[5px] transition"
            style={{
              height: `${Math.max(3, (d.value / max) * 100)}%`,
              background: "linear-gradient(180deg, var(--accent), color-mix(in srgb, var(--accent-deep) 70%, transparent))",
              opacity: d.value ? 1 : 0.22,
            }}
            title={`${d.label}: ${currency ? money(d.value, currency) : d.value}`}
          />
          <span className="truncate text-[9.5px] text-[var(--faint)]">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({
  segments,
  size = 148,
  thickness = 14,
  centerLabel,
  centerValue,
}: {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={thickness} />
          {segments.map((s) => {
            const len = (s.value / total) * c;
            const el = (
              <circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
                strokeDashoffset={-offset}
                strokeLinecap="round"
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {centerValue && <span className="numeric text-[15px] font-medium">{centerValue}</span>}
          {centerLabel && <span className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">{centerLabel}</span>}
        </div>
      </div>
      <ul className="min-w-0 space-y-2">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-[11.5px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate text-[var(--muted)]">{s.label}</span>
            <span className="numeric ml-auto text-[var(--faint)]">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sparkline({ values, color = "var(--accent)" }: { values: number[]; color?: string }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - ((v - min) / range) * 26}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 32" className="h-8 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
