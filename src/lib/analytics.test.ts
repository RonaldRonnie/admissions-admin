import { describe, expect, it } from "vitest";
import { byIntakeChannel, countBy, coverageStart, dayBuckets, formatCount, lastChange, monthBuckets, percent, total, trimToCoverage, windowChange } from "./analytics";

const NOW = new Date(2026, 10, 15, 12, 0, 0); // 15 Nov 2026

describe("monthBuckets", () => {
  it("returns the last N months, oldest first, and counts dates into them", () => {
    const buckets = monthBuckets(["2026-11-02T08:00:00", "2026-11-30T23:00:00", "2026-09-10T10:00:00", [2026, 10, 1, 9, 0]], 3, NOW);
    expect(buckets.map((b) => b.key)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(buckets.map((b) => b.value)).toEqual([1, 1, 2]);
  });

  it("ignores dates outside the window and missing dates", () => {
    const buckets = monthBuckets(["2025-01-01T00:00:00", null, "not a date"], 2, NOW);
    expect(total(buckets)).toBe(0);
  });

  it("crosses a year boundary", () => {
    const buckets = monthBuckets([], 3, new Date(2027, 0, 5));
    expect(buckets.map((b) => b.key)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});

describe("dayBuckets", () => {
  it("counts into the last N days with today last", () => {
    const buckets = dayBuckets(["2026-11-15T01:00:00", "2026-11-14T22:00:00", "2026-11-14T09:00:00", "2026-11-01T09:00:00"], 3, NOW);
    expect(buckets.map((b) => b.key)).toEqual(["2026-11-13", "2026-11-14", "2026-11-15"]);
    expect(buckets.map((b) => b.value)).toEqual([0, 2, 1]);
  });
});

describe("countBy", () => {
  const items = ["BSc", "BSc", "BBA", "BBA", "BBA", "MBA", "", null, "BIT"];

  it("sorts largest first and labels blanks", () => {
    expect(countBy(items, (x) => x)).toEqual([
      { label: "BBA", value: 3 },
      { label: "BSc", value: 2 },
      { label: "Not stated", value: 2 },
      { label: "BIT", value: 1 },
      { label: "MBA", value: 1 },
    ]);
  });

  it("folds the tail into Other so there are never more than `top` slices", () => {
    const sliced = countBy(items, (x) => x, { top: 3 });
    expect(sliced).toEqual([
      { label: "BBA", value: 3 },
      { label: "BSc", value: 2 },
      { label: "Other", value: 4 },
    ]);
    expect(total(sliced)).toBe(items.length);
  });
});

describe("percent and formatting", () => {
  it("rounds a share and guards an empty whole", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(5, 0)).toBe(0);
  });

  it("writes counts in full below ten thousand and compact above", () => {
    expect(formatCount(1284)).toBe(new Intl.NumberFormat().format(1284));
    expect(formatCount(12_900)).toMatch(/12\.9/);
    expect(formatCount(undefined)).toBe("—");
  });

  it("reports the change between the last two periods", () => {
    expect(lastChange([{ key: "a", label: "a", value: 4 }, { key: "b", label: "b", value: 7 }])).toEqual({ current: 7, previous: 4, delta: 3 });
    expect(lastChange([{ key: "a", label: "a", value: 4 }])).toBeNull();
  });
});

describe("sample coverage", () => {
  const dates = ["2026-11-10T10:00:00", "2026-10-03T10:00:00", "2026-09-20T10:00:00"];

  it("finds where a truncated sample starts, and nothing when it is complete", () => {
    expect(coverageStart(dates, true)?.toISOString().slice(0, 10)).toBe(new Date("2026-09-20T10:00:00").toISOString().slice(0, 10));
    expect(coverageStart(dates, false)).toBeNull();
  });

  it("drops the periods before the sample and its partial first period", () => {
    const months = monthBuckets(dates, 6, NOW);
    const trimmed = trimToCoverage(months, coverageStart(dates, true));
    expect(trimmed.map((b) => b.key)).toEqual(["2026-10", "2026-11"]);
    expect(trimToCoverage(months, null)).toHaveLength(6);
    const days = dayBuckets(dates, 40, NOW);
    expect(trimToCoverage(days, new Date(2026, 10, 10, 9))[0].key).toBe("2026-11-11");
  });
});

describe("windowChange", () => {
  const recent = ["2026-11-14T10:00:00", "2026-11-01T10:00:00", "2026-10-10T10:00:00", "2026-09-01T10:00:00"];

  it("compares the last N days with the N before", () => {
    expect(windowChange(recent, 30, NOW)).toEqual({ current: 2, previous: 1, delta: 1 });
  });

  it("refuses when the sample doesn't reach back over both windows", () => {
    expect(windowChange(recent, 30, NOW, new Date(2026, 9, 1))).toBeNull();
    expect(windowChange(recent, 30, NOW, new Date(2026, 8, 1))).not.toBeNull();
  });
});

describe("byIntakeChannel", () => {
  it("labels each channel, counting applications from before channels as online", () => {
    const rows = [{ channel: "ONLINE" as const }, { channel: null }, {}, { channel: "WALK_IN" as const }, { channel: "PAPER" as const }, { channel: "WALK_IN" as const }];
    expect(byIntakeChannel(rows)).toEqual([
      { label: "Online form", value: 3 },
      { label: "Walk-in at the office", value: 2 },
      { label: "Paper form", value: 1 },
    ]);
  });
});
