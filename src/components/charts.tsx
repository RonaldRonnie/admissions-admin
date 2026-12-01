import { useId, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus, Table2, type LucideProps } from "lucide-react";
import { useAccentColor } from "../lib/accentContext";
import { formatCount, percent, total as sum, type Bucket, type Slice } from "../lib/analytics";
import { EmptyState, ErrorBanner, Spinner } from "./ui";

/*
 * Colour roles for every chart in the console (the dataviz reference palette, validated for
 * adjacent-pair colour-vision separation in this order). Categorical hues are handed out in this
 * fixed order and never cycled: a ninth category folds into "Other" upstream (countBy).
 * Single-series charts take the accent instead, so they follow the theme the admin picked.
 */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"] as const;
/** Reserved for state (healthy / attention / degraded / down); always paired with a label. */
export const STATUS_COLORS = { good: "#0aac23", warning: "#fbb315", serious: "#f18a59", critical: "#dc3c3d", neutral: "#94a3b8" } as const;
const INK = { secondary: "#64748b", grid: "#e2e8f0", axis: "#cbd5e1" } as const;

type Icon = ComponentType<LucideProps>;

// ---------------------------------------------------------------------------------------------
// Panel: the glass card every chart sits in, with a title row and an optional table view.
// ---------------------------------------------------------------------------------------------

export function Panel({
  title,
  subtitle,
  icon: IconCmp,
  actions,
  table,
  loading,
  error,
  onRetry,
  footnote,
  className = "",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: Icon;
  actions?: ReactNode;
  /** The chart's numbers as rows; adds a Chart/Table toggle so nothing is colour-only. */
  table?: { label: string; value: number | string }[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  footnote?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const headingId = useId();
  return (
    <section className={`card flex min-w-0 flex-col p-5 ${className}`} aria-labelledby={headingId}>
      <header className="mb-4 flex items-start gap-3">
        {IconCmp && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-100/80 text-brand-700 ring-1 ring-brand-200/60">
            <IconCmp className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-[15px] leading-tight font-semibold text-slate-800">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {actions}
          {table && !loading && !error && (
            <button
              type="button"
              onClick={() => setAsTable((v) => !v)}
              aria-pressed={asTable}
              title={asTable ? "Show chart" : "Show as table"}
              className={`rounded-lg p-1.5 transition-colors ${asTable ? "bg-brand-100 text-brand-800" : "text-slate-400 hover:bg-white/80 hover:text-slate-700"}`}
            >
              <Table2 className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">{asTable ? "Show chart" : "Show as table"}</span>
            </button>
          )}
        </div>
      </header>
      <div className="min-w-0 flex-1">
        {loading ? (
          <div className="flex h-full min-h-32 items-center justify-center text-slate-400" role="status">
            <Spinner />
            <span className="sr-only">Loading {title}</span>
          </div>
        ) : error ? (
          <ErrorBanner error={error} onRetry={onRetry} />
        ) : asTable && table ? (
          <DataTable rows={table} />
        ) : (
          children
        )}
      </div>
      {footnote && !loading && !error && <p className="mt-3 text-xs text-slate-500">{footnote}</p>}
    </section>
  );
}

function DataTable({ rows }: { rows: { label: string; value: number | string }[] }) {
  return (
    <div className="max-h-72 overflow-y-auto rounded-xl border border-white/70 bg-white/50">
      <table className="min-w-full text-sm">
        <tbody className="divide-y divide-slate-200/70">
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="px-3 py-1.5 text-slate-600">{r.label}</td>
              <td className="px-3 py-1.5 text-right font-medium tabular-nums">{typeof r.value === "number" ? formatCount(r.value) : r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Stat tile: label, value, optional delta and 12-point sparkline.
// ---------------------------------------------------------------------------------------------

export function StatTile({
  label,
  value,
  icon: IconCmp,
  hint,
  delta,
  upIsGood = true,
  trend,
  to,
  tone = "default",
  loading,
}: {
  label: string;
  value: ReactNode;
  icon: Icon;
  hint?: ReactNode;
  /** Signed change against the period named in `hint`. */
  delta?: number | null;
  upIsGood?: boolean;
  trend?: number[];
  to?: string;
  tone?: "default" | "warn";
  loading?: boolean;
}) {
  const body = (
    <div className={`card group relative h-full overflow-hidden p-4 ${to ? "transition hover:-translate-y-0.5 hover:shadow-[0_16px_40px_-16px_rgba(15,23,42,0.28)]" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1 ${
            tone === "warn" ? "bg-amber-100/80 text-amber-700 ring-amber-200/70" : "bg-brand-100/80 text-brand-700 ring-brand-200/60"
          }`}
        >
          <IconCmp className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[28px] leading-tight font-semibold tracking-tight text-slate-900">{loading ? <Spinner className="h-5 w-5 text-slate-300" /> : value}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            {delta !== undefined && delta !== null && <Delta delta={delta} upIsGood={upIsGood} />}
            {hint && <span>{hint}</span>}
          </div>
        </div>
        {trend && trend.length > 1 && <Sparkline values={trend} />}
      </div>
    </div>
  );
  return to ? (
    <Link to={to} className="block h-full rounded-2xl">
      {body}
    </Link>
  ) : (
    body
  );
}

function Delta({ delta, upIsGood }: { delta: number; upIsGood: boolean }) {
  const good = delta === 0 ? null : delta > 0 === upIsGood;
  const Arrow = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  const cls = good === null ? "bg-slate-100 text-slate-600" : good ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800";
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium ${cls}`}>
      <Arrow className="h-3 w-3" aria-hidden="true" />
      {delta > 0 ? "+" : ""}
      {formatCount(delta)}
    </span>
  );
}

/** A 12-point trend in the de-emphasis grey with the current period dotted in the accent. */
export function Sparkline({ values, width = 84, height = 32 }: { values: number[]; width?: number; height?: number }) {
  const accent = useAccentColor(600);
  const max = Math.max(1, ...values);
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`-4 0 ${width + 8} ${height}`} className="shrink-0 overflow-visible" aria-hidden="true">
      <path d={`${d}L${width},${height}L0,${height}Z`} fill={accent} opacity={0.08} />
      <path d={d} fill="none" stroke="#94a3b8" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={3.5} fill={accent} stroke="#fff" strokeWidth={2} />
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------
// Recharts-based time series.
// ---------------------------------------------------------------------------------------------

interface TooltipLike {
  active?: boolean;
  label?: unknown;
  payload?: readonly { name?: unknown; value?: unknown; color?: string; stroke?: string; fill?: string }[];
}

function ChartTooltip({ active, label, payload, unit }: TooltipLike & { unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/80 bg-white/90 px-3 py-2 text-xs shadow-lg backdrop-blur-md">
      <p className="mb-1 font-medium text-slate-700">{String(label)}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.stroke ?? p.color ?? p.fill }} />
          <span>{String(p.name)}</span>
          <span className="ml-auto pl-3 font-semibold text-slate-900 tabular-nums">
            {typeof p.value === "number" ? formatCount(p.value) : String(p.value ?? "—")}
            {unit}
          </span>
        </p>
      ))}
    </div>
  );
}

const axisProps = {
  tickLine: false,
  tick: { fill: INK.secondary, fontSize: 11 },
} as const;

/** One series over time: a 2px line over a 10% wash, with a crosshair tooltip. */
export function TrendArea({ data, name, height = 240 }: { data: Bucket[]; name: string; height?: number }) {
  const accent = useAccentColor(600);
  const gradient = useId().replace(/:/g, "");
  return (
    <div style={{ height }} role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={0.22} />
              <stop offset="100%" stopColor={accent} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis dataKey="label" {...axisProps} axisLine={{ stroke: INK.axis }} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axisProps} axisLine={false} allowDecimals={false} width={44} />
          <Tooltip content={(p) => <ChartTooltip {...(p as TooltipLike)} />} cursor={{ stroke: INK.axis }} />
          <Area
            type="monotone"
            dataKey="value"
            name={name}
            stroke={accent}
            strokeWidth={2}
            fill={`url(#${gradient})`}
            activeDot={{ r: 4.5, stroke: "#fff", strokeWidth: 2, fill: accent }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Counts per period as columns (<=24px, 4px rounded tops), with a per-column tooltip. */
export function ColumnChart({ data, name, height = 220 }: { data: Bucket[]; name: string; height?: number }) {
  const accent = useAccentColor(600);
  return (
    <div style={{ height }} role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis dataKey="label" {...axisProps} axisLine={{ stroke: INK.axis }} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axisProps} axisLine={false} allowDecimals={false} width={44} />
          <Tooltip content={(p) => <ChartTooltip {...(p as TooltipLike)} />} cursor={{ fill: "rgba(148,163,184,0.12)" }} />
          <Bar dataKey="value" name={name} fill={accent} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface LineSeries {
  key: string;
  name: string;
}

/** Several series against one shared y-axis (never two), with a legend and crosshair tooltip. */
export function MultiLine({
  data,
  series,
  xKey,
  unit,
  height = 240,
}: {
  data: Record<string, number | string | null>[];
  series: LineSeries[];
  xKey: string;
  unit?: string;
  height?: number;
}) {
  return (
    <div>
      <Legend items={series.map((s, i) => ({ label: s.name, color: SERIES[i] }))} />
      <div style={{ height }} className="mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis dataKey={xKey} {...axisProps} axisLine={{ stroke: INK.axis }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis {...axisProps} axisLine={false} width={50} unit={unit} />
            <Tooltip content={(p) => <ChartTooltip {...(p as TooltipLike)} unit={unit} />} cursor={{ stroke: INK.axis }} />
            {series.map((s, i) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={SERIES[i]}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                activeDot={{ r: 4.5, stroke: "#fff", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// HTML charts: ranked bars, the segmented bar and meters.
// ---------------------------------------------------------------------------------------------

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} aria-hidden="true" />
          {i.label}
          {i.value && <span className="font-medium text-slate-900 tabular-nums">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/**
 * One bar per part on a shared baseline, largest first (or in the given natural order), one hue.
 * The figure sits at the bar's tip; hovering a row shows its share of the whole.
 */
export function RankedBars({ rows, empty = "Nothing to show yet.", max }: { rows: Slice[]; empty?: string; max?: number }) {
  const accent = useAccentColor(600);
  const whole = sum(rows);
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0 || whole === 0) return <EmptyState title={empty} />;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="group" title={`${r.label}: ${formatCount(r.value)} (${percent(r.value, whole)}%)`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{r.label}</span>
            <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
              {formatCount(r.value)}
              <span className="ml-1.5 text-xs font-normal text-slate-500">{percent(r.value, whole)}%</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200/60">
            <div
              className="h-full rounded-full transition-[filter] group-hover:brightness-110"
              style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / top) * 100)}%`, background: accent }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** How one whole splits, at a glance: <=6 blocks separated by a 2px surface gap, with a legend. */
export function SegmentedBar({
  parts,
  colors,
  height = 36,
  empty = "Nothing to show yet.",
}: {
  parts: Slice[];
  /** Per-part colours (e.g. status colours); defaults to the categorical order. */
  colors?: string[];
  height?: number;
  empty?: string;
}) {
  const whole = sum(parts);
  if (whole === 0) return <EmptyState title={empty} />;
  const colorOf = (i: number) => colors?.[i] ?? SERIES[i % SERIES.length];
  return (
    <div>
      <div className="flex gap-0.5 overflow-hidden rounded-lg" style={{ height }} role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.map(
          (p, i) =>
            p.value > 0 && (
              <div
                key={p.label}
                title={`${p.label}: ${formatCount(p.value)} (${percent(p.value, whole)}%)`}
                className="flex min-w-1 items-center justify-center text-xs font-semibold text-white first:rounded-l-lg last:rounded-r-lg hover:brightness-110"
                style={{ flexGrow: p.value, flexBasis: 0, background: colorOf(i), color: needsDarkInk(colorOf(i)) ? "#0b0b0b" : "#fff" }}
              >
                {percent(p.value, whole) >= 12 && `${percent(p.value, whole)}%`}
              </div>
            ),
        )}
      </div>
      <div className="mt-3">
        <Legend items={parts.map((p, i) => ({ label: p.label, color: colorOf(i), value: formatCount(p.value) }))} />
      </div>
    </div>
  );
}

/** Yellow and warning fills take near-black labels; everything else white. */
function needsDarkInk(color: string) {
  return color === SERIES[3] || color === STATUS_COLORS.warning;
}

/** A single ratio against its whole: the fill in the accent on a lighter step of the same ramp. */
export function Meter({ label, value, whole, caption }: { label: string; value: number; whole: number; caption?: ReactNode }) {
  const share = percent(value, whole);
  return (
    <div title={`${label}: ${formatCount(value)} of ${formatCount(whole)}`}>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-700">{label}</span>
        <span className="font-semibold text-slate-900 tabular-nums">
          {formatCount(value)}
          <span className="ml-1.5 text-xs font-normal text-slate-500">{caption ?? `${share}%`}</span>
        </span>
      </div>
      <div className="h-2.5 rounded-full bg-brand-100" role="meter" aria-valuemin={0} aria-valuemax={whole} aria-valuenow={value} aria-label={label}>
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, (value / Math.max(1, whole)) * 100)}%` }} />
      </div>
    </div>
  );
}

/** For a section the API refused (403) or doesn't have (404): say so instead of showing zeros. */
export function Unavailable({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 bg-white/40 px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
}
