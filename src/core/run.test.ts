import { describe, expect, it } from "vitest";
import { getLandscape } from "./landscapes";
import { CONVERGENCE_THRESHOLD, MAX_STEPS } from "./limits";
import { getOptimizer } from "./optimizers";
import { advanceRun, advanceRuns, createRun, gradientNorm, isTerminal } from "./run";
import type { Landscape } from "./types";

const bowl = getLandscape("bowl");
const saddle = getLandscape("saddle");

describe("createRun", () => {
  it("opens the ledger at step zero with the starting loss", () => {
    const optimizer = getOptimizer("sgd");
    const start = { x: 2.2, y: 1.6 };
    const run = createRun(optimizer, bowl, start);
    expect(run.optimizer).toBe(optimizer);
    expect(run.status).toBe("ready");
    expect(run.lastLossDelta).toBeNull();
    expect(run.state.iteration).toBe(0);
    expect(run.state.point).toEqual(start);
    expect(run.points).toHaveLength(1);
    expect(run.points[0]).toEqual({
      point: start,
      loss: bowl.value(start.x, start.y),
      iteration: 0,
    });
    expect(run.gradientNorm).toBeCloseTo(gradientNorm(bowl.gradient(start.x, start.y)), 12);
  });

  it("copies the start point rather than borrowing it", () => {
    const start = { x: 1, y: 2 };
    const run = createRun(getOptimizer("sgd"), bowl, start);
    start.x = 99;
    expect(run.state.point.x).toBe(1);
    expect(run.points[0]?.point.x).toBe(1);
  });
});

describe("advanceRun", () => {
  it("appends exactly one optimizer step and tracks the loss delta", () => {
    const optimizer = getOptimizer("adam");
    const run = createRun(optimizer, bowl, { x: 1.25, y: -0.4 });
    const next = advanceRun(run, bowl, 0.04);
    const stateAfter = optimizer.step(run.state, bowl, 0.04);
    expect(next).not.toBe(run);
    expect(next.state).toEqual(stateAfter);
    expect(next.state.iteration).toBe(1);
    expect(next.points).toHaveLength(2);
    expect(next.points[1]?.point).toEqual(stateAfter.point);
    expect(next.points[1]?.iteration).toBe(1);
    expect(next.points[0]).toBe(run.points[0]);
    const latest = next.points[1];
    const previous = next.points[0];
    expect(latest?.loss).toBeCloseTo(bowl.value(stateAfter.point.x, stateAfter.point.y), 12);
    expect(next.lastLossDelta).toBeCloseTo((latest?.loss ?? 0) - (previous?.loss ?? 0), 12);
    expect(next.status).toBe("descending");
    expect(next.gradientNorm).toBeCloseTo(
      gradientNorm(bowl.gradient(stateAfter.point.x, stateAfter.point.y)),
      12,
    );
  });

  it("never mutates the input run or its history", () => {
    const run = createRun(getOptimizer("momentum"), bowl, { x: 2, y: 1 });
    const snapshot = JSON.stringify(run);
    const history = run.points;
    advanceRun(run, bowl, 0.04);
    expect(JSON.stringify(run)).toBe(snapshot);
    expect(run.points).toBe(history);
    expect(run.points).toHaveLength(1);
  });

  it("settles once the gradient becomes quiet", () => {
    let run = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
    for (let i = 0; i < 100 && !isTerminal(run); i += 1) {
      run = advanceRun(run, bowl, 0.5);
    }
    expect(run.status).toBe("settled");
    expect(run.gradientNorm).toBeLessThan(CONVERGENCE_THRESHOLD);
    expect(run.points).toHaveLength(run.state.iteration + 1);
    const terminal = run;
    expect(advanceRun(run, bowl, 0.5)).toBe(terminal);
    expect(run.points).toHaveLength(terminal.points.length);
  });

  it("declares a walker off the map when the step explodes", () => {
    const optimizer = getOptimizer("sgd");
    const run = createRun(optimizer, bowl, { x: 1, y: 0 });
    const next = advanceRun(run, bowl, 20);
    expect(next.status).toBe("off-map");
    expect(next.points).toHaveLength(2);
    expect(isTerminal(next)).toBe(true);
  });

  it("stops at the horizon for a run that never settles", () => {
    let run = createRun(getOptimizer("sgd"), saddle, { x: 1.7, y: 0.2 });
    for (let i = 0; i < MAX_STEPS; i += 1) {
      run = advanceRun(run, saddle, 1e-9);
    }
    expect(run.state.iteration).toBe(MAX_STEPS);
    expect(run.status).toBe("horizon");
    expect(isTerminal(run)).toBe(true);
    expect(advanceRun(run, saddle, 1e-9)).toBe(run);
  });

  it("advances a mixed list while leaving finished walkers untouched", () => {
    const cold = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
    let settled = cold;
    while (!isTerminal(settled)) {
      settled = advanceRun(settled, bowl, 0.5);
    }
    const live = createRun(getOptimizer("adam"), bowl, { x: 1, y: 0 });
    const advanced = advanceRuns([settled, live], bowl, 0.04);
    expect(advanced[0]).toBe(settled);
    expect(advanced[1]?.state.iteration).toBe(1);
    expect(advanced[1]?.points).toHaveLength(2);
  });

  it("treats non-finite values as off the map", () => {
    const broken: Landscape = {
      ...bowl,
      value() {
        return Number.NaN;
      },
    };
    const run = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
    const next = advanceRun(run, broken, 0.01);
    expect(next.status).toBe("off-map");
  });
});
