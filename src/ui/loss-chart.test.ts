import { describe, expect, it } from "vitest";
import { getLandscape } from "../core/landscapes";
import { getOptimizer } from "../core/optimizers";
import { advanceRun, createRun, type Run } from "../core/run";
import { chooseLossAxis } from "./loss-chart";

const bowl = getLandscape("bowl");

function runWithLosses(losses: readonly number[], iteration = 10): Run {
  const base = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
  return {
    ...base,
    state: { ...base.state, iteration },
    points: losses.map((loss, index) => ({
      point: { x: index, y: 0 },
      loss,
      iteration: index,
    })),
  };
}

describe("chooseLossAxis", () => {
  it("uses the furthest step and a log window around the data", () => {
    let run = createRun(getOptimizer("adam"), bowl, { x: 1, y: 0 });
    for (let i = 0; i < 7; i += 1) {
      run = advanceRun(run, bowl, 0.04);
    }
    const axis = chooseLossAxis([run]);
    expect(axis.maxStep).toBe(7);
    expect(axis.maxExponent).toBeGreaterThanOrEqual(axis.minExponent);
    expect(axis.minExponent).toBeGreaterThanOrEqual(-9);
    expect(axis.maxExponent).toBeLessThanOrEqual(12);
  });

  it("leaves room for zeros at the bottom of the log scale", () => {
    const axis = chooseLossAxis([runWithLosses([10, 1, 0])]);
    expect(axis.minExponent).toBe(-9);
    expect(axis.maxStep).toBe(10);
  });

  it("caps a far-away diverged point so normal curves remain readable", () => {
    const axis = chooseLossAxis([runWithLosses([10, 1e12])]);
    expect(axis.maxExponent).toBe(4);
  });

  it("keeps at least one decade even for a single constant loss", () => {
    const axis = chooseLossAxis([runWithLosses([2])]);
    expect(axis.maxExponent).toBeGreaterThan(axis.minExponent);
    expect(axis.maxStep).toBeGreaterThanOrEqual(1);
  });

  it("returns a safe default for an empty run list", () => {
    const axis = chooseLossAxis([]);
    expect(axis.maxStep).toBe(1);
    expect(axis.maxExponent).toBeGreaterThan(axis.minExponent);
  });
});
