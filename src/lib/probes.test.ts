import { describe, expect, it } from "vitest";
import { percentile, summarize, type ProbeSample } from "./probes";

const sample = (apiMs: number | null, apiOk = true, dbOk = true, dbMs: number | null = 10): ProbeSample => ({ at: 0, apiOk, apiMs, dbOk, dbMs });

describe("percentile", () => {
  it("uses the nearest rank and skips missing values", () => {
    expect(percentile([50, null, 10, 40, 20, 30], 50)).toBe(30);
    expect(percentile([10, 20, 30, 40, 100], 95)).toBe(100);
    expect(percentile([null, null], 95)).toBeNull();
  });
});

describe("summarize", () => {
  it("is empty before the first sample", () => {
    const s = summarize([]);
    expect(s.samples).toBe(0);
    expect(s.apiAvailability).toBeNull();
    expect(s.lastApiMs).toBeNull();
  });

  it("computes availability, latency and failures over the window", () => {
    const s = summarize([sample(100), sample(200), sample(null, false, false, null), sample(120, true, false, 300)]);
    expect(s.apiAvailability).toBe(75);
    expect(s.dbAvailability).toBe(50);
    expect(s.failures).toBe(2);
    expect(s.lastApiMs).toBe(120);
    expect(s.medianApiMs).toBe(120);
    expect(s.p95ApiMs).toBe(200);
    expect(s.lastDbMs).toBe(300);
  });
});
