/**
 * Shared vocabulary for Fall Line's terrain and optimizer engines.
 * Everything in this folder is framework-free so it can be tested in Node.
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Domain {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export type LandscapeId = "bowl" | "saddle" | "ravine" | "pockets" | "ripples";

export interface Landscape {
  readonly id: LandscapeId;
  readonly name: string;
  /** One-line description of the terrain's character. */
  readonly tagline: string;
  /** Display-ready formula, e.g. "f(x, y) = ½x² + 3y²". */
  readonly formula: string;
  /** A memorable feature of the surface, shown in the field guide. */
  readonly feature: string;
  readonly domain: Domain;
  /** A pleasant place to release the optimizers. */
  readonly start: Vec2;
  /** A learning rate that shows interesting behaviour on this terrain. */
  readonly defaultLearningRate: number;
  /** f(x, y). */
  value(x: number, y: number): number;
  /** Analytic gradient ∇f(x, y). */
  gradient(x: number, y: number): Vec2;
}

export type OptimizerId = "sgd" | "momentum" | "nesterov" | "adagrad" | "rmsprop" | "adam";

/**
 * A deliberately generous, plain state shape. Each optimizer reads and writes
 * only the slots it needs; unused slots stay at zero. Returning a new state
 * from step() keeps trajectories and tests free of shared mutable state.
 */
export interface OptimizerState {
  readonly point: Vec2;
  readonly iteration: number;
  readonly velocity: Vec2;
  readonly accumulation: Vec2;
  readonly firstMoment: Vec2;
  readonly secondMoment: Vec2;
}

export interface OptimizerDefinition {
  readonly id: OptimizerId;
  readonly name: string;
  readonly short: string;
  /** Display-ready update rule. */
  readonly rule: string;
  /** One line about what the optimizer remembers. */
  readonly description: string;
  /** Paints the optimizer's trail; kept here so every surface agrees. */
  readonly color: string;
  /** Marker shape used on the map and in the leaderboard. */
  readonly glyph: "circle" | "square" | "triangle" | "diamond" | "cross" | "ring";
  initialState(point: Vec2): OptimizerState;
  /** One pure update. `learningRate` is the effective step size for this optimizer. */
  step(state: OptimizerState, landscape: Landscape, learningRate: number): OptimizerState;
}
