import { useCallback, useEffect, useRef, useState } from "react";
import { adminHealth, databaseHealth } from "../api/endpoints";

/** One round of checks, timed from this browser (so it includes the network to the API). */
export interface ProbeSample {
  at: number;
  apiOk: boolean;
  apiMs: number | null;
  dbOk: boolean;
  dbMs: number | null;
  error?: string;
}

export interface ProbeSummary {
  samples: number;
  /** Share of samples where the API answered, 0-100; null before the first sample. */
  apiAvailability: number | null;
  dbAvailability: number | null;
  lastApiMs: number | null;
  medianApiMs: number | null;
  p95ApiMs: number | null;
  lastDbMs: number | null;
  p95DbMs: number | null;
  failures: number;
}

/** Nearest-rank percentile of the defined values; null when there are none. */
export function percentile(values: (number | null)[], p: number): number | null {
  const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

export function summarize(samples: ProbeSample[]): ProbeSummary {
  const n = samples.length;
  const last = samples[n - 1];
  const share = (ok: (s: ProbeSample) => boolean) => (n ? Math.round((samples.filter(ok).length / n) * 1000) / 10 : null);
  return {
    samples: n,
    apiAvailability: share((s) => s.apiOk),
    dbAvailability: share((s) => s.dbOk),
    lastApiMs: last?.apiMs ?? null,
    medianApiMs: percentile(samples.map((s) => s.apiMs), 50),
    p95ApiMs: percentile(samples.map((s) => s.apiMs), 95),
    lastDbMs: last?.dbMs ?? null,
    p95DbMs: percentile(samples.map((s) => s.dbMs), 95),
    failures: samples.filter((s) => !s.apiOk || !s.dbOk).length,
  };
}

async function timed(fn: () => Promise<unknown>): Promise<{ ok: boolean; ms: number | null; error?: string }> {
  const start = performance.now();
  try {
    await fn();
    return { ok: true, ms: Math.round(performance.now() - start) };
  } catch (error) {
    // A 503 from the database check still measured a round trip; a network failure didn't.
    const status = (error as { status?: number }).status;
    return { ok: false, ms: status ? Math.round(performance.now() - start) : null, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function runProbe(): Promise<ProbeSample> {
  const [api, db] = await Promise.all([timed(adminHealth), timed(databaseHealth)]);
  return { at: Date.now(), apiOk: api.ok, apiMs: api.ms, dbOk: db.ok, dbMs: db.ms, error: api.error ?? db.error };
}

/**
 * Probes the API every `intervalMs` while not paused, keeping the newest `keep` samples in
 * memory. Nothing is stored: the window starts fresh each time the page opens.
 */
export function useProbes(intervalMs: number, paused: boolean, keep = 120) {
  const [samples, setSamples] = useState<ProbeSample[]>([]);
  const [running, setRunning] = useState(false);
  const inFlight = useRef(false);

  const probe = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRunning(true);
    try {
      const sample = await runProbe();
      setSamples((prev) => [...prev, sample].slice(-keep));
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  }, [keep]);

  useEffect(() => {
    if (paused) return;
    probe();
    const id = setInterval(probe, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, paused, probe]);

  return { samples, running, probeNow: probe, clear: () => setSamples([]) };
}
