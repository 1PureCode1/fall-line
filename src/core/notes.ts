import { formatLoss } from "./format";
import { MAX_STEPS } from "./limits";
import type { Run, RunPoint } from "./run";
import type { Landscape } from "./types";

function lastPoints(points: readonly RunPoint[], count: number): RunPoint[] {
  return points.slice(Math.max(0, points.length - count));
}

/**
 * A deliberately simple oscillation test: if either coordinate's direction
 * flips at least twice in the recent record, the walker is zig-zagging.
 */
export function isZigzagging(points: readonly RunPoint[]): boolean {
  if (points.length < 6) {
    return false;
  }
  const recent = lastPoints(points, 6);
  let xFlips = 0;
  let yFlips = 0;
  let previousX = 0;
  let previousY = 0;
  for (let i = 1; i < recent.length; i += 1) {
    const before = recent[i - 1];
    const after = recent[i];
    if (before === undefined || after === undefined) {
      continue;
    }
    const dx = after.point.x - before.point.x;
    const dy = after.point.y - before.point.y;
    if (i > 1) {
      if (dx * previousX < 0) {
        xFlips += 1;
      }
      if (dy * previousY < 0) {
        yFlips += 1;
      }
    }
    previousX = dx;
    previousY = dy;
  }
  return xFlips >= 2 || yFlips >= 2;
}

function recentProgress(points: readonly RunPoint[], count: number): number {
  const recent = lastPoints(points, count);
  const start = recent[0];
  const end = recent[recent.length - 1];
  if (start === undefined || end === undefined) {
    return 0;
  }
  return start.loss - end.loss;
}

/**
 * Turn a run's status and recent history into one readable field note.
 * The copy is intentionally heuristic: it describes what the record shows,
 * not a hidden "true" state of the optimizer.
 */
export function describeRun(run: Run, landscape: Landscape): string {
  const name = run.optimizer.name;
  const latest = run.points[run.points.length - 1];
  const loss = latest?.loss ?? Number.NaN;

  if (run.status === "ready") {
    return `${name} is waiting at the drop point. ${run.optimizer.description}`;
  }

  if (run.status === "off-map") {
    return `${name} took a step the terrain could not contain. Its path has left the map — that is an overshoot, not a lesson about the valley. Try a smaller step size.`;
  }

  if (run.status === "settled") {
    const caution =
      landscape.id === "pockets" || landscape.id === "ripples"
        ? " On this terrain a quiet gradient only means it found a valley, not the deepest one."
        : "";
    return `${name} has settled where the gradient falls below 0.001. Its latest loss is ${formatLoss(loss)}.${caution}`;
  }

  if (run.status === "horizon") {
    return `After ${MAX_STEPS} steps ${name} is still moving. It has not settled — try a different step size, or another terrain, to see what is slowing it down.`;
  }

  if (run.lastLossDelta !== null && run.lastLossDelta > Math.max(1e-12, Math.abs(loss) * 1e-9)) {
    return `${name} climbed uphill on its latest step. The walker overshot; when a step is larger than the valley is wide, even a correct gradient can send you backwards.`;
  }

  if (isZigzagging(run.points)) {
    return `${name} is zig-zagging across the valley. The gradient is pointing across the walls more than down the floor — a familiar sign of a step size that is too large for the terrain's narrow direction.`;
  }

  if (run.points.length > 20) {
    const progress = recentProgress(run.points, 20);
    if (progress < Math.max(1e-9, Math.abs(loss) * 0.005)) {
      return `${name} is inching along. Recent steps are changing the loss by less than half a percent — a flat shoulder, a tiny step size, or a badly scaled valley can all look like this.`;
    }
  }

  return `${name} is descending, one local slope at a time. Its latest loss is ${formatLoss(loss)}. ${run.optimizer.description}`;
}
