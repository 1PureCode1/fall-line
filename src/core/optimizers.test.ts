import { describe, expect, it } from "vitest";
import { getLandscape } from "./landscapes";
import { getOptimizer, OPTIMIZERS } from "./optimizers";
import type { Landscape, OptimizerId, OptimizerState, Vec2 } from "./types";

const OPTIMIZER_ORDER: readonly OptimizerId[] = [
  "sgd",
  "momentum",
  "nesterov",
  "adagrad",
  "rmsprop",
  "adam",
];

const ALPHA = 0.1;

/** f(x, y) = ½(x² + y²), with gradient (x, y). */
const QUADRATIC: Landscape = {
  id: "bowl",
  name: "Unit Bowl",
  tagline: "A quadratic test surface.",
  formula: "f(x, y) = ½(x² + y²)",
  feature: "One minimum at (0, 0)",
  domain: { xMin: -2, xMax: 2, yMin: -2, yMax: 2 },
  start: { x: 1, y: 0 },
  defaultLearningRate: ALPHA,
  value(x, y) {
    return 0.5 * (x * x + y * y);
  },
  gradient(x, y) {
    return { x, y };
  },
};

const STATE_VECTOR_KEYS = [
  "point",
  "velocity",
  "accumulation",
  "firstMoment",
  "secondMoment",
] as const;

const MEMORY_KEYS = ["velocity", "accumulation", "firstMoment", "secondMoment"] as const;

type MemoryKey = (typeof MEMORY_KEYS)[number];

const USED_MEMORY: Record<OptimizerId, readonly MemoryKey[]> = {
  sgd: [],
  momentum: ["velocity"],
  nesterov: ["velocity"],
  adagrad: ["accumulation"],
  rmsprop: ["secondMoment"],
  adam: ["firstMoment", "secondMoment"],
};

const EXPECTED_METADATA = [
  {
    id: "sgd",
    name: "Vanilla SGD",
    short: "SGD",
    color: "#E04F2F",
    glyph: "circle",
  },
  {
    id: "momentum",
    name: "Momentum",
    short: "Mom",
    color: "#2E5BFF",
    glyph: "square",
  },
  {
    id: "nesterov",
    name: "Nesterov Accelerated",
    short: "NAG",
    color: "#8B3DFF",
    glyph: "triangle",
  },
  {
    id: "adagrad",
    name: "AdaGrad",
    short: "AdaGrad",
    color: "#A16207",
    glyph: "diamond",
  },
  {
    id: "rmsprop",
    name: "RMSProp",
    short: "RMSProp",
    color: "#0F766E",
    glyph: "cross",
  },
  {
    id: "adam",
    name: "Adam",
    short: "Adam",
    color: "#D81B60",
    glyph: "ring",
  },
] as const;

/** Closed-form position after the first step on QUADRATIC from (1, 0). */
const FIRST_STEP_X: Record<OptimizerId, number> = {
  sgd: 1 - ALPHA,
  momentum: 1 - ALPHA,
  nesterov: 1 - ALPHA,
  adagrad: 1 - ALPHA / (1 + 1e-8),
  rmsprop: 1 - ALPHA / (Math.sqrt(0.1) + 1e-8),
  adam: 1 - ALPHA / (1 + 1e-8),
};

const FIRST_STEP_MEMORY_X: Record<OptimizerId, Partial<Record<MemoryKey, number>>> = {
  sgd: {},
  momentum: { velocity: -ALPHA },
  nesterov: { velocity: -ALPHA },
  adagrad: { accumulation: 1 },
  rmsprop: { secondMoment: 0.1 },
  adam: { firstMoment: 0.1, secondMoment: 0.001 },
};

function initialQuadraticState(id: OptimizerId): OptimizerState {
  return getOptimizer(id).initialState(QUADRATIC.start);
}

function firstStep(id: OptimizerId, learningRate = ALPHA): OptimizerState {
  return getOptimizer(id).step(initialQuadraticState(id), QUADRATIC, learningRate);
}

function firstTwoSteps(id: OptimizerId): readonly [OptimizerState, OptimizerState] {
  const first = firstStep(id);
  return [first, getOptimizer(id).step(first, QUADRATIC, ALPHA)];
}

function freezeState(state: OptimizerState): OptimizerState {
  Object.freeze(state.point);
  Object.freeze(state.velocity);
  Object.freeze(state.accumulation);
  Object.freeze(state.firstMoment);
  Object.freeze(state.secondMoment);
  return Object.freeze(state);
}

describe("optimizer metadata", () => {
  it("is exported in the documented order", () => {
    expect(OPTIMIZERS.map((optimizer) => optimizer.id)).toEqual(OPTIMIZER_ORDER);
  });

  it("has unique ids, colors, names, abbreviations, and glyphs", () => {
    const ids = OPTIMIZERS.map((optimizer) => optimizer.id);
    const colors = OPTIMIZERS.map((optimizer) => optimizer.color);
    const names = OPTIMIZERS.map((optimizer) => optimizer.name);
    const shorts = OPTIMIZERS.map((optimizer) => optimizer.short);
    const glyphs = OPTIMIZERS.map((optimizer) => optimizer.glyph);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(colors).size).toBe(colors.length);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(shorts).size).toBe(shorts.length);
    expect(new Set(glyphs).size).toBe(glyphs.length);
  });

  it("keeps the UI-facing labels, colors, and glyphs exact", () => {
    for (const expected of EXPECTED_METADATA) {
      const optimizer = getOptimizer(expected.id);
      expect(optimizer).toMatchObject(expected);
      expect(optimizer.color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("ships display-ready rules and descriptions", () => {
    for (const optimizer of OPTIMIZERS) {
      expect(optimizer.rule).toContain("θ");
      expect(optimizer.rule).toContain("α");
      expect(optimizer.rule).toContain("∇f");
      expect(optimizer.rule.length).toBeGreaterThan(10);
      expect(optimizer.description.length).toBeGreaterThan(20);
      expect(optimizer.description.endsWith(".")).toBe(true);
    }
  });

  it("rejects unknown optimizer ids at runtime", () => {
    expect(() => getOptimizer("lion" as OptimizerId)).toThrow(/Unknown optimizer/);
  });
});

describe("optimizer state transitions", () => {
  it("starts at the requested point with no memory and no iterations", () => {
    const start: Vec2 = { x: 1.25, y: -0.5 };
    for (const optimizer of OPTIMIZERS) {
      const state = optimizer.initialState(start);
      expect(state.iteration).toBe(0);
      expect(state.point).toEqual(start);
      for (const key of MEMORY_KEYS) {
        expect(state[key]).toEqual({ x: 0, y: 0 });
      }
    }
  });

  it("matches the closed-form first step for all six optimizers", () => {
    for (const optimizer of OPTIMIZERS) {
      const stepped = firstStep(optimizer.id);
      expect(stepped.iteration).toBe(1);
      expect(stepped.point.x).toBeCloseTo(FIRST_STEP_X[optimizer.id], 12);
      expect(stepped.point.y).toBeCloseTo(0, 14);
    }
  });

  it("records the right first-step memory", () => {
    for (const optimizer of OPTIMIZERS) {
      const stepped = firstStep(optimizer.id);
      const expected = FIRST_STEP_MEMORY_X[optimizer.id];
      for (const key of MEMORY_KEYS) {
        expect(stepped[key].x).toBeCloseTo(expected[key] ?? 0, 14);
        expect(stepped[key].y).toBeCloseTo(0, 14);
      }
    }
  });

  it("Momentum carries its velocity into the second step", () => {
    const [first, second] = firstTwoSteps("momentum");
    const firstPosition = 1 - ALPHA; // 0.9
    const firstVelocity = -ALPHA; // -0.1
    const secondVelocity = 0.9 * firstVelocity - ALPHA * firstPosition; // -0.18
    const secondPosition = firstPosition + secondVelocity; // 0.72

    expect(first.point.x).toBeCloseTo(firstPosition, 12);
    expect(first.velocity.x).toBeCloseTo(firstVelocity, 12);
    expect(second.iteration).toBe(2);
    expect(second.velocity.x).toBeCloseTo(secondVelocity, 12);
    expect(second.point.x).toBeCloseTo(secondPosition, 12);
    expect(second.velocity.y).toBeCloseTo(0, 14);
    expect(second.point.y).toBeCloseTo(0, 14);
  });

  it("Nesterov evaluates at the lookahead and carries its velocity", () => {
    const [first, second] = firstTwoSteps("nesterov");
    const firstPosition = 1 - ALPHA; // 0.9
    const firstVelocity = -ALPHA; // -0.1
    const lookahead = firstPosition + 0.9 * firstVelocity; // 0.81
    const secondVelocity = 0.9 * firstVelocity - ALPHA * lookahead; // -0.171
    const secondPosition = firstPosition + secondVelocity; // 0.729

    expect(first.point.x).toBeCloseTo(firstPosition, 12);
    expect(first.velocity.x).toBeCloseTo(firstVelocity, 12);
    expect(second.iteration).toBe(2);
    expect(second.point.x).toBeCloseTo(secondPosition, 12);
    expect(second.point.x).toBeCloseTo(0.729, 12);
    // Using the gradient at θ (0.72) instead of the lookahead would miss this.
    expect(second.point.x).not.toBeCloseTo(0.72, 6);
    expect(second.velocity.x).toBeCloseTo(secondVelocity, 12);
    expect(second.point.y).toBeCloseTo(0, 14);
    expect(second.velocity.y).toBeCloseTo(0, 14);
  });

  it("Nesterov only ever queries the gradient at the lookahead point", () => {
    const calls: Vec2[] = [];
    const monitored: Landscape = {
      ...QUADRATIC,
      gradient(x, y) {
        calls.push({ x, y });
        return { x, y };
      },
    };
    const nesterov = getOptimizer("nesterov");

    const first = nesterov.step(nesterov.initialState(QUADRATIC.start), monitored, ALPHA);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.x).toBeCloseTo(1, 12);
    expect(calls[0]?.y).toBeCloseTo(0, 14);

    const second = nesterov.step(first, monitored, ALPHA);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.x).toBeCloseTo(0.81, 12);
    expect(calls[1]?.y).toBeCloseTo(0, 14);
    expect(second.point.x).toBeCloseTo(0.729, 12);
  });

  it("AdaGrad accumulates squared gradients across steps", () => {
    const [first, second] = firstTwoSteps("adagrad");
    const firstPosition = 1 - ALPHA / (1 + 1e-8);
    const gradientAtSecond = firstPosition;
    const accumulated = 1 + gradientAtSecond * gradientAtSecond;
    const secondPosition =
      firstPosition - (ALPHA * gradientAtSecond) / (Math.sqrt(accumulated) + 1e-8);

    expect(first.accumulation.x).toBeCloseTo(1, 12);
    expect(second.accumulation.x).toBeCloseTo(accumulated, 12);
    expect(second.point.x).toBeCloseTo(secondPosition, 12);
    expect(second.iteration).toBe(2);
    expect(second.accumulation.y).toBeCloseTo(0, 14);
    expect(second.point.y).toBeCloseTo(0, 14);
  });

  it("RMSProp carries its decaying second moment across steps", () => {
    const [first, second] = firstTwoSteps("rmsprop");
    const firstPosition = 1 - ALPHA / (Math.sqrt(0.1) + 1e-8);
    const gradientAtSecond = firstPosition;
    const secondMoment = 0.9 * 0.1 + 0.1 * gradientAtSecond * gradientAtSecond;
    const secondPosition =
      firstPosition - (ALPHA * gradientAtSecond) / (Math.sqrt(secondMoment) + 1e-8);

    expect(first.secondMoment.x).toBeCloseTo(0.1, 12);
    expect(second.secondMoment.x).toBeCloseTo(secondMoment, 12);
    expect(second.point.x).toBeCloseTo(secondPosition, 12);
    expect(second.iteration).toBe(2);
    expect(second.secondMoment.y).toBeCloseTo(0, 14);
    expect(second.point.y).toBeCloseTo(0, 14);
  });

  it("Adam carries both moments and applies bias correction each step", () => {
    const [first, second] = firstTwoSteps("adam");
    const firstPosition = 1 - ALPHA / (1 + 1e-8);
    const firstMoment = 0.1;
    const firstSecondMoment = 0.001;

    const secondFirstMoment = 0.9 * firstMoment + 0.1 * firstPosition;
    const secondSecondMoment = 0.999 * firstSecondMoment + 0.001 * firstPosition * firstPosition;
    const biasCorrectedFirst = secondFirstMoment / (1 - 0.9 ** 2);
    const biasCorrectedSecond = secondSecondMoment / (1 - 0.999 ** 2);
    const secondPosition =
      firstPosition - (ALPHA * biasCorrectedFirst) / (Math.sqrt(biasCorrectedSecond) + 1e-8);

    expect(first.firstMoment.x).toBeCloseTo(firstMoment, 12);
    expect(first.secondMoment.x).toBeCloseTo(firstSecondMoment, 14);
    expect(second.firstMoment.x).toBeCloseTo(secondFirstMoment, 12);
    expect(second.secondMoment.x).toBeCloseTo(secondSecondMoment, 12);
    expect(second.point.x).toBeCloseTo(secondPosition, 12);
    expect(second.iteration).toBe(2);
    expect(second.firstMoment.y).toBeCloseTo(0, 14);
    expect(second.secondMoment.y).toBeCloseTo(0, 14);
    expect(second.point.y).toBeCloseTo(0, 14);
  });
});

describe("purity and memory ownership", () => {
  it("never mutates an input state or its vectors", () => {
    for (const optimizer of OPTIMIZERS) {
      const initial = optimizer.initialState(QUADRATIC.start);
      const initialSnapshot = structuredClone(initial);
      const frozenInitial = freezeState(initial);

      const first = optimizer.step(frozenInitial, QUADRATIC, ALPHA);
      expect(frozenInitial).toEqual(initialSnapshot);
      expect(first.iteration).toBe(1);
      expect(first.point).not.toBe(frozenInitial.point);
      for (const key of STATE_VECTOR_KEYS) {
        expect(first[key]).not.toBe(frozenInitial[key]);
      }

      const firstSnapshot = structuredClone(first);
      const frozenFirst = freezeState(first);
      const second = optimizer.step(frozenFirst, QUADRATIC, ALPHA);
      expect(frozenFirst).toEqual(firstSnapshot);
      expect(second.iteration).toBe(2);
      expect(frozenFirst.iteration).toBe(1);
      for (const key of STATE_VECTOR_KEYS) {
        expect(second[key]).not.toBe(frozenFirst[key]);
      }
    }
  });

  it("gives every state its own vectors, even for one definition", () => {
    for (const optimizer of OPTIMIZERS) {
      const a = optimizer.initialState(QUADRATIC.start);
      const b = optimizer.initialState(QUADRATIC.start);

      expect(a).not.toBe(b);
      expect(a.point).not.toBe(QUADRATIC.start);
      expect(a.point).not.toBe(b.point);
      for (const key of STATE_VECTOR_KEYS) {
        expect(a[key]).not.toBe(b[key]);
      }
      expect(new Set(STATE_VECTOR_KEYS.map((key) => a[key])).size).toBe(STATE_VECTOR_KEYS.length);

      const a1 = optimizer.step(a, QUADRATIC, ALPHA);
      const b1 = optimizer.step(b, QUADRATIC, ALPHA);
      expect(a1).not.toBe(b1);
      expect(a1).not.toBe(a);
      expect(new Set(STATE_VECTOR_KEYS.map((key) => a1[key])).size).toBe(STATE_VECTOR_KEYS.length);
      for (const key of STATE_VECTOR_KEYS) {
        expect(a1[key]).not.toBe(a[key]);
        expect(a1[key]).not.toBe(b1[key]);
      }
      expect(a1).toEqual(b1);
    }
  });

  it("leaves unused memory slots at zero after both steps", () => {
    for (const optimizer of OPTIMIZERS) {
      const used = USED_MEMORY[optimizer.id];
      for (const state of firstTwoSteps(optimizer.id)) {
        for (const key of MEMORY_KEYS) {
          if (!used.includes(key)) {
            expect(state[key]).toEqual({ x: 0, y: 0 });
          }
        }
        for (const key of used) {
          expect(state[key].x).not.toBe(0);
        }
      }
    }
  });
});

describe("end to end", () => {
  it("Adam descends The Bowl to a low loss", () => {
    const bowl = getLandscape("bowl");
    const adam = getOptimizer("adam");
    const learningRate = 0.04;

    let state = adam.initialState(bowl.start);
    const initialLoss = bowl.value(bowl.start.x, bowl.start.y);
    for (let step = 0; step < 400; step += 1) {
      state = adam.step(state, bowl, learningRate);
    }

    const finalLoss = bowl.value(state.point.x, state.point.y);
    expect(state.iteration).toBe(400);
    expect(finalLoss).toBeLessThan(0.01);
    expect(finalLoss).toBeLessThan(initialLoss / 100);
  });
});
