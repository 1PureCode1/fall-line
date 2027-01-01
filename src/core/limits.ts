import type { LandscapeId, OptimizerId } from "./types";

/** How long a run may continue before it is declared to have reached the horizon. */
export const MAX_STEPS = 600;

/** Steps attempted per second while the animation is playing. */
export const STEPS_PER_SECOND = 90;

/** A gradient shorter than this counts as "settled". */
export const CONVERGENCE_THRESHOLD = 1e-3;

/** The endpoints of the logarithmic step-size slider. */
export const LR_MIN = 0.0002;
export const LR_MAX = 0.2;
export const SLIDER_MAX = 1000;

export const DEFAULT_TERRAIN: LandscapeId = "bowl";

/**
 * The walkers on the map when the page first opens. The other optimizers are
 * a click away; starting with a short race keeps the first frame legible.
 */
export const DEFAULT_VISIBLE: readonly OptimizerId[] = [
  "sgd",
  "momentum",
  "nesterov",
  "adagrad",
  "rmsprop",
  "adam",
];
