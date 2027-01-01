import type { OptimizerDefinition, OptimizerId, OptimizerState, Vec2 } from "./types";

/** Fixed hyperparameters, kept next to the rules that use them. */
const MOMENTUM_BETA = 0.9;
const NESTEROV_BETA = 0.9;
const ADAGRAD_EPSILON = 1e-8;
const RMSPROP_RHO = 0.9;
const RMSPROP_EPSILON = 1e-8;
const ADAM_BETA1 = 0.9;
const ADAM_BETA2 = 0.999;
const ADAM_EPSILON = 1e-8;

const zero = (): Vec2 => ({ x: 0, y: 0 });

type Memory = Partial<
  Pick<OptimizerState, "velocity" | "accumulation" | "firstMoment" | "secondMoment">
>;

/**
 * Assembles a complete, freshly allocated state. Memory slots that are not
 * supplied get their own zero vector, so no two states ever alias.
 */
function buildState(point: Vec2, iteration: number, memory: Memory): OptimizerState {
  return {
    point,
    iteration,
    velocity: memory.velocity ?? zero(),
    accumulation: memory.accumulation ?? zero(),
    firstMoment: memory.firstMoment ?? zero(),
    secondMoment: memory.secondMoment ?? zero(),
  };
}

function freshInitialState(point: Vec2): OptimizerState {
  return buildState({ x: point.x, y: point.y }, 0, {});
}

export const OPTIMIZERS: readonly OptimizerDefinition[] = [
  {
    id: "sgd",
    name: "Vanilla SGD",
    short: "SGD",
    rule: "θ ← θ − α∇f(θ)",
    description: "It remembers nothing: every step is a fresh look at the local gradient.",
    color: "#E04F2F",
    glyph: "circle",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const gradient = landscape.gradient(state.point.x, state.point.y);
      const point = {
        x: state.point.x - learningRate * gradient.x,
        y: state.point.y - learningRate * gradient.y,
      };
      return buildState(point, state.iteration + 1, {});
    },
  },
  {
    id: "momentum",
    name: "Momentum",
    short: "Mom",
    rule: "v ← βv − α∇f(θ);  θ ← θ + v   ·   β = 0.9",
    description:
      "It remembers where it was going, letting accumulated velocity carry it through flat patches and small bumps.",
    color: "#2E5BFF",
    glyph: "square",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const gradient = landscape.gradient(state.point.x, state.point.y);
      const velocity = {
        x: MOMENTUM_BETA * state.velocity.x - learningRate * gradient.x,
        y: MOMENTUM_BETA * state.velocity.y - learningRate * gradient.y,
      };
      const point = {
        x: state.point.x + velocity.x,
        y: state.point.y + velocity.y,
      };
      return buildState(point, state.iteration + 1, { velocity });
    },
  },
  {
    id: "nesterov",
    name: "Nesterov Accelerated",
    short: "NAG",
    rule: "θ̃ ← θ + βv;  v ← βv − α∇f(θ̃);  θ ← θ + v   ·   β = 0.9",
    description:
      "It remembers its velocity and peeks at the gradient where that momentum is about to carry it.",
    color: "#8B3DFF",
    glyph: "triangle",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const lookaheadX = state.point.x + NESTEROV_BETA * state.velocity.x;
      const lookaheadY = state.point.y + NESTEROV_BETA * state.velocity.y;
      // Nesterov's gradient is taken at the lookahead, never at θ itself.
      const gradient = landscape.gradient(lookaheadX, lookaheadY);
      const velocity = {
        x: NESTEROV_BETA * state.velocity.x - learningRate * gradient.x,
        y: NESTEROV_BETA * state.velocity.y - learningRate * gradient.y,
      };
      const point = {
        x: state.point.x + velocity.x,
        y: state.point.y + velocity.y,
      };
      return buildState(point, state.iteration + 1, { velocity });
    },
  },
  {
    id: "adagrad",
    name: "AdaGrad",
    short: "AdaGrad",
    rule: "G ← G + (∇f)²;  θ ← θ − α∇f/(√G + ε)   ·   ε = 1e-8",
    description:
      "It remembers every squared gradient so far, shrinking the step size in directions that have already been steep.",
    color: "#A16207",
    glyph: "diamond",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const gradient = landscape.gradient(state.point.x, state.point.y);
      const accumulation = {
        x: state.accumulation.x + gradient.x * gradient.x,
        y: state.accumulation.y + gradient.y * gradient.y,
      };
      const point = {
        x:
          state.point.x -
          (learningRate * gradient.x) / (Math.sqrt(accumulation.x) + ADAGRAD_EPSILON),
        y:
          state.point.y -
          (learningRate * gradient.y) / (Math.sqrt(accumulation.y) + ADAGRAD_EPSILON),
      };
      return buildState(point, state.iteration + 1, { accumulation });
    },
  },
  {
    id: "rmsprop",
    name: "RMSProp",
    short: "RMSProp",
    rule: "s ← ρs + (1 − ρ)(∇f)²;  θ ← θ − α∇f/(√s + ε)   ·   ρ = 0.9, ε = 1e-8",
    description:
      "It remembers a decaying average of recent squared gradients, so the step size adapts to the latest terrain.",
    color: "#0F766E",
    glyph: "cross",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const gradient = landscape.gradient(state.point.x, state.point.y);
      const secondMoment = {
        x: RMSPROP_RHO * state.secondMoment.x + (1 - RMSPROP_RHO) * gradient.x * gradient.x,
        y: RMSPROP_RHO * state.secondMoment.y + (1 - RMSPROP_RHO) * gradient.y * gradient.y,
      };
      const point = {
        x:
          state.point.x -
          (learningRate * gradient.x) / (Math.sqrt(secondMoment.x) + RMSPROP_EPSILON),
        y:
          state.point.y -
          (learningRate * gradient.y) / (Math.sqrt(secondMoment.y) + RMSPROP_EPSILON),
      };
      return buildState(point, state.iteration + 1, { secondMoment });
    },
  },
  {
    id: "adam",
    name: "Adam",
    short: "Adam",
    rule: "m ← β₁m + (1 − β₁)∇f;  s ← β₂s + (1 − β₂)(∇f)²;  m̂ ← m/(1 − β₁ᵗ);  ŝ ← s/(1 − β₂ᵗ);  θ ← θ − αm̂/(√ŝ + ε)   ·   β₁ = 0.9, β₂ = 0.999, ε = 1e-8",
    description:
      "It tracks two running moments — the gradient's direction and its squared magnitude — and corrects both for their early bias.",
    color: "#D81B60",
    glyph: "ring",
    initialState: freshInitialState,
    step(state, landscape, learningRate) {
      const iteration = state.iteration + 1;
      const gradient = landscape.gradient(state.point.x, state.point.y);
      const firstMoment = {
        x: ADAM_BETA1 * state.firstMoment.x + (1 - ADAM_BETA1) * gradient.x,
        y: ADAM_BETA1 * state.firstMoment.y + (1 - ADAM_BETA1) * gradient.y,
      };
      const secondMoment = {
        x: ADAM_BETA2 * state.secondMoment.x + (1 - ADAM_BETA2) * gradient.x * gradient.x,
        y: ADAM_BETA2 * state.secondMoment.y + (1 - ADAM_BETA2) * gradient.y * gradient.y,
      };
      const firstMomentHat = {
        x: firstMoment.x / (1 - ADAM_BETA1 ** iteration),
        y: firstMoment.y / (1 - ADAM_BETA1 ** iteration),
      };
      const secondMomentHat = {
        x: secondMoment.x / (1 - ADAM_BETA2 ** iteration),
        y: secondMoment.y / (1 - ADAM_BETA2 ** iteration),
      };
      const point = {
        x:
          state.point.x -
          (learningRate * firstMomentHat.x) / (Math.sqrt(secondMomentHat.x) + ADAM_EPSILON),
        y:
          state.point.y -
          (learningRate * firstMomentHat.y) / (Math.sqrt(secondMomentHat.y) + ADAM_EPSILON),
      };
      return buildState(point, iteration, { firstMoment, secondMoment });
    },
  },
];

export function getOptimizer(id: OptimizerId): OptimizerDefinition {
  const optimizer = OPTIMIZERS.find((candidate) => candidate.id === id);
  if (!optimizer) {
    throw new Error(`Unknown optimizer: ${id}`);
  }
  return optimizer;
}
