import { describe, expect, it } from "vitest";
import { estimateIndustryJobProgress } from "./industryProgress";

describe("estimateIndustryJobProgress", () => {
  const start = "2026-01-01T00:00:00.000Z";
  const end = "2026-01-01T01:00:00.000Z";

  it("clamps the estimate to the reported job interval", () => {
    expect(estimateIndustryJobProgress(start, end, new Date("2025-12-31T23:00:00.000Z"))).toBe(0);
    expect(estimateIndustryJobProgress(start, end, new Date("2026-01-01T00:30:00.000Z"))).toBe(50);
    expect(estimateIndustryJobProgress(start, end, new Date("2026-01-01T02:00:00.000Z"))).toBe(100);
  });

  it("omits estimates for invalid or non-positive intervals", () => {
    const now = new Date("2026-01-01T00:30:00.000Z");
    expect(estimateIndustryJobProgress("invalid", end, now)).toBeNull();
    expect(estimateIndustryJobProgress(start, start, now)).toBeNull();
    expect(estimateIndustryJobProgress(end, start, now)).toBeNull();
  });
});
