import { describe, expect, it } from "vitest";
import { formatMinutes, formatShortTime, formatSize } from "./format";

describe("formatMinutes", () => {
  it("uses the biggest unit that makes sense", () => {
    expect([null, 0.4, 1, 59.4, 59.6, 60, 125, 2879, 2880, 4320].map(formatMinutes)).toEqual([
      "None yet", "Under 1 min", "1 min", "59 min", "1 h", "1 h", "2 h 5 min", "47 h 59 min", "2 days", "3 days",
    ]);
  });
});

describe("formatSize", () => {
  it("shows KB or MB", () => {
    expect([10, 2048, 1572864].map(formatSize)).toEqual(["1 KB", "2 KB", "1.5 MB"]);
  });
});

describe("formatShortTime", () => {
  it("leaves out the day only when it is today in Sri Lanka", () => {
    const now = new Date("2026-12-23T19:00:00Z"); // 00:30 on the 24th in Colombo
    expect(formatShortTime("2026-12-24T03:30:00Z", now)).toBe("09:00");
    expect(formatShortTime("2026-12-23T10:00:00Z", now)).toBe("23 Dec, 15:30");
  });
});
