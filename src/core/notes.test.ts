import { describe, expect, it } from "vitest";
import { getLandscape } from "./landscapes";
import { MAX_STEPS } from "./limits";
import { describeRun, isZigzagging } from "./notes";
import { getOptimizer } from "./optimizers";
import { advanceRun, createRun, type Run, type RunPoint } from "./run";

const bowl = getLandscape("bowl");
const pockets = getLandscape("pockets");

function points(...xs: number[]): RunPoint[] {
  return xs.map((x, index) => ({
    point: { x, y: 0 },
    loss: 100 - index,
    iteration: index,
  }));
}

function fakeRun(overrides: Partial<Run>): Run {
  const optimizer = getOptimizer("sgd");
  return {
    optimizer,
    state: optimizer.initialState({ x: 1, y: 0 }),
    status: "descending",
    points: [{ point: { x: 1, y: 0 }, loss: 10, iteration: 0 }],
    gradientNorm: 1,
    lastLossDelta: -1,
    ...overrides,
  };
}

describe("isZigzagging", () => {
  it("needs at least six points before making a claim", () => {
    expect(isZigzagging(points(0, 1, 0, 1, 0))).toBe(false);
  });

  it("spots repeated direction changes", () => {
    expect(isZigzagging(points(0, 1, 0, 1, 0, 1))).toBe(true);
  });

  it("does not flag a steady march", () => {
    expect(isZigzagging(points(0, 1, 2, 3, 4, 5))).toBe(false);
  });
});

describe("describeRun", () => {
  it("introduces the walker while it waits at the drop point", () => {
    const run = createRun(getOptimizer("adam"), bowl, { x: 1, y: 0 });
    const note = describeRun(run, bowl);
    expect(note).toContain("Adam");
    expect(note).toContain(run.optimizer.description);
  });

  it("explains an off-map explosion", () => {
    const run = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
    const escaped = advanceRun(run, bowl, 20);
    expect(escaped.status).toBe("off-map");
    expect(describeRun(escaped, bowl)).toContain("left the map");
  });

  it("explains a settled run and adds terrain caution where appropriate", () => {
    let run = createRun(getOptimizer("sgd"), bowl, { x: 1, y: 0 });
    for (let i = 0; i < 100 && run.status !== "settled"; i += 1) {
      run = advanceRun(run, bowl, 0.5);
    }
    expect(describeRun(run, bowl)).toContain("settled");

    const quiet = fakeRun({
      status: "settled",
      optimizer: getOptimizer("adam"),
      points: [{ point: { x: 3, y: 2 }, loss: 0, iteration: 12 }],
    });
    expect(describeRun(quiet, pockets)).toContain("not the deepest one");
  });

  it("mentions the horizon", () => {
    const run = fakeRun({
      status: "horizon",
      points: [{ point: { x: 1, y: 0 }, loss: 10, iteration: MAX_STEPS }],
    });
    const note = describeRun(run, bowl);
    expect(note).toContain(String(MAX_STEPS));
    expect(note).toContain("still moving");
  });

  it("calls out an uphill step", () => {
    const run = fakeRun({
      points: points(0, 1, 2, 3, 4).map((point, index) => ({
        ...point,
        loss: 10 - index,
      })),
      lastLossDelta: 0.5,
    });
    expect(describeRun(run, bowl)).toContain("climbed uphill");
  });

  it("spots zig-zagging across a ravine", () => {
    const oscillating = points(0, 1, 0, 1, 0, 1).map((point, index) => ({
      ...point,
      loss: 50 - index,
    }));
    const run = fakeRun({
      points: oscillating,
      lastLossDelta: -1,
      optimizer: getOptimizer("momentum"),
    });
    expect(describeRun(run, getLandscape("ravine"))).toContain("zig-zagging");
  });

  it("notices when progress has almost stalled", () => {
    const creeping = Array.from({ length: 21 }, (_, index) => ({
      point: { x: index * 0.1, y: 0 },
      loss: 10 - index * 1e-8,
      iteration: index,
    }));
    const run = fakeRun({
      points: creeping,
      lastLossDelta: -1e-9,
      optimizer: getOptimizer("nesterov"),
    });
    expect(describeRun(run, bowl)).toContain("inching along");
  });

  it("falls back to a plain steady-progress note", () => {
    const steady = Array.from({ length: 8 }, (_, index) => ({
      point: { x: index, y: 0 },
      loss: 10 - index,
      iteration: index,
    }));
    const run = fakeRun({
      points: steady,
      lastLossDelta: -1,
      optimizer: getOptimizer("rmsprop"),
    });
    expect(describeRun(run, bowl)).toContain("descending");
  });
});
