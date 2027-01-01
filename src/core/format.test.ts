import { describe, expect, it } from "vitest";
import { compactNumber, formatAlpha, formatCoordinate, formatLoss, formatStep } from "./format";

describe("formatLoss", () => {
  it("uses readable fixed-precision forms for ordinary losses", () => {
    expect(formatLoss(0)).toBe("0");
    expect(formatLoss(0.48214)).toBe("0.4821");
    expect(formatLoss(2.3456)).toBe("2.35");
    expect(formatLoss(12.345)).toBe("12.35");
    expect(formatLoss(123.45)).toBe("123.5");
  });

  it("switches to compact scientific notation at the extremes", () => {
    expect(formatLoss(1234)).toBe("1.2e3");
    expect(formatLoss(0.00042)).toBe("4.2e-4");
    expect(formatLoss(-0.00042)).toBe("-4.2e-4");
  });

  it("never leaks NaN or Infinity into the interface", () => {
    expect(formatLoss(Number.NaN)).toBe("—");
    expect(formatLoss(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("small formatters", () => {
  it("rounds coordinates and normalises negative zero", () => {
    expect(formatCoordinate(1.23456)).toBe("1.23");
    expect(formatCoordinate(-0.001)).toBe("0.00");
    expect(formatCoordinate(Number.NaN)).toBe("—");
  });

  it("formats learning rates without trailing noise", () => {
    expect(formatAlpha(0.0015)).toBe("0.0015");
    expect(formatAlpha(0.04)).toBe("0.04");
    expect(formatAlpha(0.2)).toBe("0.2");
    expect(formatAlpha(0.0002)).toBe("0.0002");
    expect(formatAlpha(0)).toBe("0");
  });

  it("pads steps and compacts round-trip numbers", () => {
    expect(formatStep(0)).toBe("000");
    expect(formatStep(7)).toBe("007");
    expect(formatStep(1234)).toBe("1234");
    expect(compactNumber(0.0015)).toBe("0.0015");
    expect(compactNumber(-1.234567, 4)).toBe("-1.235");
    expect(compactNumber(Number.NaN)).toBe("0");
  });
});
