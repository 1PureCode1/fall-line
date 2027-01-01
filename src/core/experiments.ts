import type { LandscapeId, OptimizerId } from "./types";

export interface Experiment {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly terrain: LandscapeId;
  /** Multiplier applied to the terrain's recommended α; defaults to 1. */
  readonly learningRateScale?: number;
  readonly visible: readonly OptimizerId[];
  readonly focused: OptimizerId;
}

/**
 * Small, deliberately opinionated starting points for the field guide.
 * They use the same app state as the manual controls; nothing here is a
 * special-case simulation.
 */
export const EXPERIMENTS = [
  {
    id: "ravine-step",
    title: "Turn the step size up on The Ravine.",
    description:
      "At twice the recommended α, SGD zig-zags, Momentum arrives late, and Nesterov can leave the sheet entirely.",
    terrain: "ravine",
    learningRateScale: 2,
    visible: ["sgd", "momentum", "nesterov"],
    focused: "sgd",
  },
  {
    id: "bowl-duel",
    title: "Race SGD against Adam on The Bowl.",
    description: "One remembers nothing; one keeps two running averages of the slope.",
    terrain: "bowl",
    visible: ["sgd", "adam"],
    focused: "sgd",
  },
  {
    id: "ripples-bottom",
    title: "Find a false bottom on The Ripples.",
    description:
      "Settled is not the same as deepest. Watch three walkers make themselves comfortable in a local valley.",
    terrain: "ripples",
    visible: ["sgd", "momentum", "adam"],
    focused: "sgd",
  },
] as const satisfies readonly Experiment[];

export function getExperiment(id: string | undefined): Experiment | undefined {
  return EXPERIMENTS.find((experiment) => experiment.id === id);
}
