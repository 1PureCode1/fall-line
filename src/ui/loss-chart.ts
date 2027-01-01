import type { Run } from "../core/run";
import { drawMarker } from "./glyphs";
import { CHART_FONT, OPTIMIZER_DASHES, UI_COLORS } from "./palettes";

export interface LossAxis {
  readonly minExponent: number;
  readonly maxExponent: number;
  readonly maxStep: number;
}

const LOG_FLOOR = -9;
const LOG_CEILING = 12;
const MAX_HEADROOM = 1e3;

/**
 * Choose a stable log-scale window: never hide the initial loss, never let one
 * far-away diverged point compress every useful curve into a single line.
 */
export function chooseLossAxis(runs: readonly Run[]): LossAxis {
  let maxStep = 0;
  let minPositive = Number.POSITIVE_INFINITY;
  let maxLoss = 0;
  let hasNonPositive = false;
  let initialLoss = 1;
  let initialTaken = false;

  for (const run of runs) {
    maxStep = Math.max(maxStep, run.state.iteration);
    const first = run.points[0];
    if (!initialTaken && first !== undefined && Number.isFinite(first.loss) && first.loss > 0) {
      initialLoss = first.loss;
      initialTaken = true;
    }
    for (const point of run.points) {
      if (!Number.isFinite(point.loss)) {
        continue;
      }
      if (point.loss > 0) {
        minPositive = Math.min(minPositive, point.loss);
        maxLoss = Math.max(maxLoss, point.loss);
      } else {
        hasNonPositive = true;
      }
    }
  }

  if (!Number.isFinite(minPositive)) {
    minPositive = 1;
  }
  if (!Number.isFinite(maxLoss) || maxLoss <= 0) {
    maxLoss = 1;
  }

  let minExponent = Math.floor(Math.log10(minPositive));
  if (hasNonPositive) {
    minExponent = Math.min(minExponent, LOG_FLOOR);
  }
  minExponent = Math.max(LOG_FLOOR, minExponent);

  const allowedMax = Math.min(Math.max(initialLoss * MAX_HEADROOM, 1), 10 ** LOG_CEILING);
  let maxExponent = Math.ceil(Math.log10(Math.max(maxLoss, minPositive)));
  maxExponent = Math.min(maxExponent, Math.ceil(Math.log10(allowedMax)));
  if (maxExponent <= minExponent) {
    maxExponent = minExponent + 1;
  }

  return { minExponent, maxExponent, maxStep: Math.max(1, maxStep) };
}

function clampLossForAxis(loss: number, axis: LossAxis): number {
  const exponent = loss > 0 ? Math.log10(loss) : axis.minExponent;
  return Math.min(axis.maxExponent, Math.max(axis.minExponent, exponent));
}

function exponentLabel(exponent: number): string {
  return `1e${exponent}`.replace("-", "−");
}

/**
 * Draw the (supplemental) loss curves. Typography and colors come from the
 * shared palette so the chart sits quietly inside the observation sheet.
 */
export function drawLossChart(
  canvas: HTMLCanvasElement,
  runs: readonly Run[],
  focusedId: string | null,
): void {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) {
    return;
  }
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const targetWidth = Math.max(1, Math.round(rect.width * dpr));
  const targetHeight = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }
  const context = canvas.getContext("2d");
  if (context === null) {
    return;
  }

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);

  const width = rect.width;
  const height = rect.height;
  const padLeft = 35;
  const padRight = 6;
  const padTop = 7;
  const padBottom = 17;
  const plotWidth = Math.max(1, width - padLeft - padRight);
  const plotHeight = Math.max(1, height - padTop - padBottom);
  const axis = chooseLossAxis(runs);
  const range = axis.maxExponent - axis.minExponent;

  const yForExponent = (exponent: number): number =>
    padTop + (1 - (exponent - axis.minExponent) / range) * plotHeight;
  const xForStep = (step: number): number => padLeft + (step / axis.maxStep) * plotWidth;

  context.save();
  context.font = CHART_FONT;
  context.fillStyle = UI_COLORS.muted;
  context.strokeStyle = UI_COLORS.chartGrid;
  context.lineWidth = 1;
  context.textBaseline = "middle";
  context.textAlign = "right";

  const ticks = [
    axis.maxExponent,
    Math.round((axis.maxExponent + axis.minExponent) / 2),
    axis.minExponent,
  ];
  for (const exponent of new Set(ticks)) {
    const y = yForExponent(exponent);
    context.beginPath();
    context.moveTo(padLeft, Math.round(y) + 0.5);
    context.lineTo(width - padRight, Math.round(y) + 0.5);
    context.stroke();
    context.fillText(exponentLabel(exponent), padLeft - 6, y);
  }

  context.textBaseline = "top";
  context.textAlign = "left";
  context.fillText("0", padLeft, height - padBottom + 5);
  const midStep = Math.round(axis.maxStep / 2);
  if (plotWidth > 180 && midStep > 0 && midStep < axis.maxStep) {
    context.textAlign = "center";
    context.fillText(String(midStep), xForStep(midStep), height - padBottom + 5);
  }
  context.textAlign = "right";
  context.fillText(String(axis.maxStep), width - padRight, height - padBottom + 5);

  context.save();
  context.beginPath();
  context.rect(padLeft, padTop, plotWidth, plotHeight);
  context.clip();
  context.lineCap = "round";
  context.lineJoin = "round";

  const ordered = [...runs].sort((a, b) => {
    const aFocused = a.optimizer.id === focusedId ? 1 : 0;
    const bFocused = b.optimizer.id === focusedId ? 1 : 0;
    return aFocused - bFocused;
  });

  for (const run of ordered) {
    const focused = run.optimizer.id === focusedId;
    context.beginPath();
    let started = false;
    let lastX = padLeft;
    let lastY = padTop;
    for (const point of run.points) {
      if (!Number.isFinite(point.loss)) {
        continue;
      }
      const exponent = clampLossForAxis(point.loss, axis);
      const x = xForStep(point.iteration);
      const y = yForExponent(exponent);
      if (!started) {
        context.moveTo(x, y);
        started = true;
      } else {
        context.lineTo(x, y);
      }
      lastX = x;
      lastY = y;
    }
    if (!started) {
      continue;
    }
    context.strokeStyle = run.optimizer.color;
    context.globalAlpha = focused ? 1 : 0.86;
    context.lineWidth = focused ? 2.1 : 1.45;
    context.setLineDash([...(OPTIMIZER_DASHES[run.optimizer.id] ?? [])]);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
    drawMarker(
      context,
      run.optimizer.glyph,
      lastX,
      lastY,
      focused ? 2.7 : 2.1,
      run.optimizer.color,
      UI_COLORS.chartDot,
      focused,
    );
  }
  context.restore();
  context.restore();
}
