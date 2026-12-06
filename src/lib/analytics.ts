import { APPLICATION_CHANNEL_LABELS, type ApiDateTime, type Application } from "../api/types";
import { toDate } from "./format";

export interface Bucket {
  key: string;
  label: string;
  value: number;
}

export interface Slice {
  label: string;
  value: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dayKey = (d: Date) => `${monthKey(d)}-${pad(d.getDate())}`;

/** Counts dates into the last `months` calendar months, oldest first, the current month last. */
export function monthBuckets(values: ApiDateTime[], months: number, now = new Date()): Bucket[] {
  const buckets: Bucket[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString(undefined, { month: "short", ...(d.getMonth() === 0 || i === months - 1 ? { year: "2-digit" } : {}) });
    buckets.push({ key: monthKey(d), label, value: 0 });
  }
  return fill(buckets, values, monthKey);
}

/** Counts dates into the last `days` days, oldest first, today last. */
export function dayBuckets(values: ApiDateTime[], days: number, now = new Date()): Bucket[] {
  const buckets: Bucket[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    buckets.push({ key: dayKey(d), label: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }), value: 0 });
  }
  return fill(buckets, values, dayKey);
}

function fill(buckets: Bucket[], values: ApiDateTime[], keyOf: (d: Date) => string): Bucket[] {
  const index = new Map(buckets.map((b) => [b.key, b]));
  for (const value of values) {
    const date = toDate(value);
    const bucket = date && index.get(keyOf(date));
    if (bucket) bucket.value += 1;
  }
  return buckets;
}

/**
 * Counts items by a label, largest first. Past `top` labels the tail folds into one "Other"
 * slice (a ninth colour or bar is never invented), and blank labels count as `emptyLabel`.
 */
export function countBy<T>(
  items: T[],
  labelOf: (item: T) => string | null | undefined,
  { top = Infinity, otherLabel = "Other", emptyLabel = "Not stated" }: { top?: number; otherLabel?: string; emptyLabel?: string } = {},
): Slice[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = labelOf(item)?.trim() || emptyLabel;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const sorted = [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  if (sorted.length <= top) return sorted;
  const kept = sorted.slice(0, top - 1);
  const rest = sorted.slice(top - 1).reduce((n, s) => n + s.value, 0);
  return [...kept, { label: otherLabel, value: rest }];
}

/** A share as a whole-number percentage; 0 when there is no whole. */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

const compactFormat = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const fullFormat = new Intl.NumberFormat();

/** 1,284 in full; 12.9K / 4.2M once a figure reaches five digits. */
export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Math.abs(n) >= 10_000 ? compactFormat.format(n) : fullFormat.format(n);
}

/** The change between the last two buckets, or null when there is no earlier period to compare. */
export function lastChange(buckets: Bucket[]): { current: number; previous: number; delta: number } | null {
  if (buckets.length < 2) return null;
  const current = buckets[buckets.length - 1].value;
  const previous = buckets[buckets.length - 2].value;
  return { current, previous, delta: current - previous };
}

/** Sum of bucket values. */
export const total = (rows: { value: number }[]) => rows.reduce((n, r) => n + r.value, 0);

/** "Based on the 500 most recent of 2,431 applications…" when a chart only saw part of the data. */
export function sampleNote(seen: number, all: number, noun: string): string | undefined {
  return seen < all ? `Based on the ${formatCount(seen)} most recent of ${formatCount(all)} ${noun}; earlier periods are left out.` : undefined;
}

/**
 * Where a newest-first sample stops being complete: its oldest date when the sample is truncated
 * (rows < total), or null when it holds everything. Periods before this would read as false zeros.
 */
export function coverageStart(values: ApiDateTime[], truncated: boolean): Date | null {
  if (!truncated) return null;
  let oldest: Date | null = null;
  for (const value of values) {
    const date = toDate(value);
    if (date && (!oldest || date < oldest)) oldest = date;
  }
  return oldest;
}

/** Drops buckets the sample doesn't fully cover: everything up to and including the start's period. */
export function trimToCoverage(buckets: Bucket[], start: Date | null): Bucket[] {
  if (!start) return buckets;
  return buckets.filter((b) => b.key > (b.key.length === 7 ? monthKey(start) : dayKey(start)));
}

/**
 * The count in the last `days` days against the `days` before, or null when the sample doesn't
 * reach back over both windows. Rolling windows, so a month that started yesterday can't read as
 * a collapse against the whole of the last one.
 */
export function windowChange(values: ApiDateTime[], days: number, now = new Date(), coveredSince: Date | null = null) {
  const end = now.getTime();
  const span = days * 86_400_000;
  if (coveredSince && coveredSince.getTime() > end - 2 * span) return null;
  let current = 0;
  let previous = 0;
  for (const value of values) {
    const t = toDate(value)?.getTime();
    if (t === undefined || t > end) continue;
    if (t > end - span) current += 1;
    else if (t > end - 2 * span) previous += 1;
  }
  return { current, previous, delta: current - previous };
}

/**
 * Applications by how they came in. Those from before the API recorded it (V17) all came through
 * the online form, as the migration itself assumes.
 */
export function byIntakeChannel(applications: Pick<Application, "channel">[]): Slice[] {
  return countBy(applications, (a) => APPLICATION_CHANNEL_LABELS[a.channel ?? "ONLINE"] ?? a.channel);
}
