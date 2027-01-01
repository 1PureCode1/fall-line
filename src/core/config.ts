import { compactNumber } from "./format";
import { getLandscape, LANDSCAPES } from "./landscapes";
import { DEFAULT_TERRAIN, DEFAULT_VISIBLE, LR_MAX, LR_MIN, MAX_STEPS, SLIDER_MAX } from "./limits";
import { OPTIMIZERS } from "./optimizers";
import type { LandscapeId, OptimizerId, Vec2 } from "./types";

export interface PlaygroundConfig {
  readonly terrain: LandscapeId;
  readonly learningRate: number;
  readonly start: Vec2;
  readonly visible: readonly OptimizerId[];
  readonly focused: OptimizerId;
  /** Number of pre-computed steps; zero means "start from the drop point". */
  readonly steps: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isLandscapeId(value: string | null): value is LandscapeId {
  return value !== null && LANDSCAPES.some((landscape) => landscape.id === value);
}

function readFiniteParam(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name);
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function canonicalOptimizers(ids: Iterable<OptimizerId>): OptimizerId[] {
  const wanted = new Set(ids);
  return OPTIMIZERS.map((optimizer) => optimizer.id).filter((id) => wanted.has(id));
}

function readVisible(params: URLSearchParams): OptimizerId[] {
  const raw = params.get("methods");
  if (raw === null) {
    return canonicalOptimizers(DEFAULT_VISIBLE);
  }
  const valid = new Set(OPTIMIZERS.map((optimizer) => optimizer.id));
  const requested = raw
    .split(",")
    .map((part) => part.trim())
    .filter((part): part is OptimizerId => valid.has(part as OptimizerId));
  const visible = canonicalOptimizers(requested);
  return visible.length > 0 ? visible : canonicalOptimizers(DEFAULT_VISIBLE);
}

function firstVisible(visible: readonly OptimizerId[]): OptimizerId {
  return visible[0] ?? DEFAULT_VISIBLE[0] ?? "sgd";
}

export function defaultConfig(terrainId: LandscapeId = DEFAULT_TERRAIN): PlaygroundConfig {
  const landscape = getLandscape(terrainId);
  const visible = canonicalOptimizers(DEFAULT_VISIBLE);
  return {
    terrain: terrainId,
    learningRate: landscape.defaultLearningRate,
    start: { ...landscape.start },
    visible,
    focused: firstVisible(visible),
    steps: 0,
  };
}

/**
 * Read a complete configuration from a location search string. Every field is
 * independently validated and falls back to the terrain's own defaults, so a
 * hand-edited or truncated link can never put the map in an impossible state.
 */
export function parseConfig(search: string): PlaygroundConfig {
  const params = new URLSearchParams(search);
  const terrainParam = params.get("terrain");
  const terrain: LandscapeId = isLandscapeId(terrainParam) ? terrainParam : DEFAULT_TERRAIN;
  const landscape = getLandscape(terrain);

  const rawLr = readFiniteParam(params, "lr");
  const learningRate =
    rawLr === null ? landscape.defaultLearningRate : clamp(rawLr, LR_MIN, LR_MAX);

  const rawX = readFiniteParam(params, "x");
  const rawY = readFiniteParam(params, "y");
  const start: Vec2 =
    rawX !== null && rawY !== null
      ? {
          x: clamp(rawX, landscape.domain.xMin, landscape.domain.xMax),
          y: clamp(rawY, landscape.domain.yMin, landscape.domain.yMax),
        }
      : { ...landscape.start };

  const visible = readVisible(params);
  const focusParam = params.get("focus");
  const focused =
    focusParam !== null && visible.includes(focusParam as OptimizerId)
      ? (focusParam as OptimizerId)
      : firstVisible(visible);

  const rawSteps = readFiniteParam(params, "steps");
  const steps = rawSteps === null ? 0 : clamp(Math.trunc(rawSteps), 0, MAX_STEPS);

  return { terrain, learningRate, start, visible, focused, steps };
}

/**
 * Turn a configuration into a readable query string. Only include `steps`
 * when the caller wants a shareable snapshot; ordinary URL synchronisation
 * should omit it so a refresh starts a fresh run.
 */
export function toQueryString(
  config: PlaygroundConfig,
  options: { includeSteps?: boolean } = {},
): string {
  const params = new URLSearchParams();
  params.set("terrain", config.terrain);
  params.set("lr", compactNumber(config.learningRate));
  params.set("x", compactNumber(config.start.x));
  params.set("y", compactNumber(config.start.y));
  params.set("methods", config.visible.join(","));
  params.set("focus", config.focused);
  if (options.includeSteps) {
    params.set("steps", String(Math.trunc(config.steps)));
  }
  return params.toString();
}

/** Map a 0–1000 slider position onto the logarithmic learning-rate range. */
export function sliderToLearningRate(position: number): number {
  const t = clamp(position, 0, SLIDER_MAX) / SLIDER_MAX;
  return LR_MIN * (LR_MAX / LR_MIN) ** t;
}

/** Inverse of sliderToLearningRate; rounded because the slider is integral. */
export function learningRateToSlider(learningRate: number): number {
  const clamped = clamp(learningRate, LR_MIN, LR_MAX);
  const t = Math.log(clamped / LR_MIN) / Math.log(LR_MAX / LR_MIN);
  return Math.round(clamp(t, 0, 1) * SLIDER_MAX);
}
