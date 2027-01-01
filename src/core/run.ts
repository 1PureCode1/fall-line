import { CONVERGENCE_THRESHOLD, MAX_STEPS } from "./limits";
import type { Landscape, OptimizerDefinition, OptimizerState, Vec2 } from "./types";

export type RunStatus = "ready" | "descending" | "settled" | "off-map" | "horizon";

export interface RunPoint {
  readonly point: Vec2;
  readonly loss: number;
  readonly iteration: number;
}

export interface Run {
  readonly optimizer: OptimizerDefinition;
  readonly state: OptimizerState;
  readonly status: RunStatus;
  readonly points: readonly RunPoint[];
  readonly gradientNorm: number;
  readonly lastLossDelta: number | null;
}

const LOSS_CEILING = 1e12;

export function isTerminalStatus(status: RunStatus): boolean {
  return status === "settled" || status === "off-map" || status === "horizon";
}

export function isTerminal(run: Run): boolean {
  return isTerminalStatus(run.status);
}

export function gradientNorm(gradient: Vec2): number {
  return Math.hypot(gradient.x, gradient.y);
}

/** A run that is waiting at the drop point, with its opening ledger entry. */
export function createRun(optimizer: OptimizerDefinition, landscape: Landscape, start: Vec2): Run {
  const point = { x: start.x, y: start.y };
  const loss = landscape.value(point.x, point.y);
  const gradient = landscape.gradient(point.x, point.y);
  return {
    optimizer,
    state: optimizer.initialState(point),
    status: "ready",
    points: [{ point, loss, iteration: 0 }],
    gradientNorm: gradientNorm(gradient),
    lastLossDelta: null,
  };
}

function hasEscaped(point: Vec2, loss: number, gradient: Vec2, landscape: Landscape): boolean {
  const { domain } = landscape;
  const spanX = domain.xMax - domain.xMin;
  const spanY = domain.yMax - domain.yMin;
  const farOutside =
    point.x < domain.xMin - spanX ||
    point.x > domain.xMax + spanX ||
    point.y < domain.yMin - spanY ||
    point.y > domain.yMax + spanY;
  return (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(loss) ||
    !Number.isFinite(gradient.x) ||
    !Number.isFinite(gradient.y) ||
    Math.abs(loss) > LOSS_CEILING ||
    farOutside
  );
}

/**
 * Advance a run by exactly one optimizer step. The input run is never mutated;
 * the new run shares the old history prefix and appends one ledger entry.
 */
export function advanceRun(run: Run, landscape: Landscape, learningRate: number): Run {
  if (isTerminal(run)) {
    return run;
  }

  const previous = run.points[run.points.length - 1];
  const state = run.optimizer.step(run.state, landscape, learningRate);
  const point = state.point;
  const loss = landscape.value(point.x, point.y);
  const gradient = landscape.gradient(point.x, point.y);
  const norm = gradientNorm(gradient);
  const iteration = state.iteration;

  let status: RunStatus = "descending";
  if (hasEscaped(point, loss, gradient, landscape)) {
    status = "off-map";
  } else if (norm < CONVERGENCE_THRESHOLD) {
    status = "settled";
  } else if (iteration >= MAX_STEPS) {
    status = "horizon";
  }

  return {
    optimizer: run.optimizer,
    state,
    status,
    points: [...run.points, { point, loss, iteration }],
    gradientNorm: norm,
    lastLossDelta: previous === undefined ? null : loss - previous.loss,
  };
}

/** Advance every run in a list, leaving finished walkers exactly as they were. */
export function advanceRuns(
  runs: readonly Run[],
  landscape: Landscape,
  learningRate: number,
): Run[] {
  return runs.map((run) => advanceRun(run, landscape, learningRate));
}
