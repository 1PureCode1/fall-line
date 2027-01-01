import { describe, expect, it } from "vitest";
import { getLandscape } from "../core/landscapes";
import { getOptimizer } from "../core/optimizers";
import { advanceRun, createRun, type Run } from "../core/run";
import { activeRuns, allTerminal, currentStep, runStateSummary } from "./state";

const bowl = getLandscape("bowl");

function makeRun(id: "sgd" | "adam" = "sgd"): Run {
  return createRun(getOptimizer(id), bowl, { x: 1, y: 0 });
}

describe("currentStep and allTerminal", () => {
  it("reports the furthest run and treats an empty list as unfinished", () => {
    const first = makeRun();
    const second = advanceRun(makeRun("adam"), bowl, 0.04);
    expect(currentStep([])).toBe(0);
    expect(currentStep([first, second])).toBe(1);
    expect(allTerminal([])).toBe(false);
    expect(allTerminal([first, second])).toBe(false);
  });

  it("detects a list in which every walker has stopped", () => {
    let a = makeRun();
    let b = createRun(getOptimizer("sgd"), bowl, { x: -0.5, y: 0 });
    for (let i = 0; i < 500 && !allTerminal([a, b]); i += 1) {
      a = advanceRun(a, bowl, 0.5);
      b = advanceRun(b, bowl, 0.5);
    }
    expect(allTerminal([a, b])).toBe(true);
    expect(currentStep([a, b])).toBeGreaterThan(0);
  });

  it("counts the walkers that are still moving", () => {
    const fresh = makeRun();
    const moved = advanceRun(makeRun(), bowl, 0.04);
    expect(activeRuns([fresh, moved])).toHaveLength(2);
    let finished = makeRun();
    while (!allTerminal([finished])) {
      finished = advanceRun(finished, bowl, 0.5);
    }
    expect(activeRuns([finished, fresh])).toEqual([fresh]);
    expect(activeRuns([finished])).toEqual([]);
  });
});

describe("runStateSummary", () => {
  it("distinguishes ready, running, paused and done states", () => {
    const ready = makeRun();
    expect(runStateSummary([ready], false)).toEqual({
      label: "Ready",
      kind: "ready",
    });
    expect(runStateSummary([ready], true)).toEqual({
      label: "Descending",
      kind: "running",
    });

    const oneStep = advanceRun(ready, bowl, 0.04);
    expect(runStateSummary([oneStep], true)).toEqual({
      label: "Descending",
      kind: "running",
    });
    expect(runStateSummary([oneStep], false)).toEqual({
      label: "Paused",
      kind: "paused",
    });

    let finished = makeRun();
    while (!allTerminal([finished])) {
      finished = advanceRun(finished, bowl, 0.5);
    }
    expect(runStateSummary([finished], false)).toEqual({
      label: "Finished",
      kind: "done",
    });
  });
});
