/**
 * Static cartographic background for a loss landscape.
 *
 * The pipeline is deliberately split into pure, Node-testable helpers:
 *
 *   1. `buildElevationRaster`  – robust elevation normalisation + colour ramp.
 *   2. `buildHillshadeRaster`  – a soft, low-resolution northwest hillshade.
 *   3. `traceContourLevels` / `selectContourLevels` – real marching-squares
 *      contour geometry, drawn afterwards as crisp full-DPR vector lines.
 *
 * `renderTerrain` only orchestrates those helpers and canvas drawing.
 */

import type { Domain, Landscape, Vec2 } from "../core/types";

export interface TerrainPalette {
  /** Base paper colour, also used for antialiasing edges. */
  paper: string;
  /** Hex colour stops for elevation, from lowest to highest; at least 2. */
  elevation: readonly string[];
  /** Thin contour line colour (hex or rgba). */
  contour: string;
  /** Stronger index-contour colour (hex or rgba). */
  contourMajor: string;
  /** Overlay colour for hillshade, e.g. "rgba(23, 40, 32, 0.14)". */
  shade: string;
}

export interface TerrainOptions {
  /** CSS pixel width. */
  width: number;
  /** CSS pixel height. */
  height: number;
  /** Device pixel ratio (>= 1). */
  pixelRatio: number;
  palette: TerrainPalette;
}

export interface Projection {
  toCanvas(p: Vec2): Vec2;
  toDomain(p: Vec2): Vec2;
}

/** x maps linearly left→right; y maps linearly bottom→top (screen y is inverted). */
export function createProjection(domain: Domain, width: number, height: number): Projection {
  const xSpan = domain.xMax - domain.xMin;
  const ySpan = domain.yMax - domain.yMin;
  const pixelWidth = Number.isFinite(width) ? width : 0;
  const pixelHeight = Number.isFinite(height) ? height : 0;
  const hasX = Number.isFinite(xSpan) && xSpan !== 0;
  const hasY = Number.isFinite(ySpan) && ySpan !== 0;
  const midX = (domain.xMin + domain.xMax) / 2;
  const midY = (domain.yMin + domain.yMax) / 2;

  return {
    toCanvas(p: Vec2): Vec2 {
      return {
        x: hasX ? ((p.x - domain.xMin) / xSpan) * pixelWidth : pixelWidth / 2,
        y: hasY ? pixelHeight - ((p.y - domain.yMin) / ySpan) * pixelHeight : pixelHeight / 2,
      };
    },
    toDomain(p: Vec2): Vec2 {
      return {
        x: hasX && pixelWidth !== 0 ? domain.xMin + (p.x / pixelWidth) * xSpan : midX,
        y:
          hasY && pixelHeight !== 0
            ? domain.yMin + ((pixelHeight - p.y) / pixelHeight) * ySpan
            : midY,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface Rgba extends Rgb {
  readonly a: number;
}

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Parse the CSS colour notation this module needs: `#rgb`, `#rgba`, `#rrggbb`,
 * `#rrggbbaa`, `rgb(...)` and `rgba(...)` (comma or space separated).
 * Returns `null` for anything else.
 */
export function parseColor(input: string): Rgba | null {
  if (typeof input !== "string") return null;
  const text = input.trim().toLowerCase();
  if (text.length === 0) return null;

  if (text.startsWith("#")) {
    const hex = text.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0]! + hex[0]!, 16);
      const g = Number.parseInt(hex[1]! + hex[1]!, 16);
      const b = Number.parseInt(hex[2]! + hex[2]!, 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  const match = /^rgba?\(([^)]*)\)$/.exec(text);
  if (!match) return null;
  const body = match[1] ?? "";
  const parts = body.split(/[\s,/]+/).filter((part) => part.length > 0);
  if (parts.length < 3 || parts.length > 4) return null;

  const channels: number[] = [];
  for (let i = 0; i < 3; i++) {
    const part = parts[i]!;
    const value = part.endsWith("%") ? (Number(part.slice(0, -1)) / 100) * 255 : Number(part);
    if (!Number.isFinite(value)) return null;
    channels.push(clamp01(value / 255) * 255);
  }
  const alphaPart = parts[3];
  let alpha = 1;
  if (alphaPart !== undefined) {
    const value = alphaPart.endsWith("%")
      ? Number(alphaPart.slice(0, -1)) / 100
      : Number(alphaPart);
    if (!Number.isFinite(value)) return null;
    alpha = clamp01(value);
  }
  return { r: channels[0]!, g: channels[1]!, b: channels[2]!, a: alpha };
}

interface RgbStop {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Parse an elevation ramp, dropping invalid stops. */
function parseElevationStops(stops: readonly string[]): RgbStop[] {
  const parsed: RgbStop[] = [];
  for (const stop of stops) {
    const colour = parseColor(stop);
    if (colour) parsed.push({ r: colour.r, g: colour.g, b: colour.b });
  }
  return parsed;
}

/** Blend two RGB stops. Returns rounded integer channels. */
function blendRgb(a: RgbStop, b: RgbStop, t: number): RgbStop {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

/**
 * Sample an evenly spaced elevation ramp at `t` in [0, 1].
 * Returns integer sRGB channels. Values outside [0, 1] clamp.
 */
export function sampleElevationRamp(stops: readonly string[], t: number): Rgb {
  const colors = parseElevationStops(stops);
  const stop = sampleStops(colors, t);
  return { r: stop.r, g: stop.g, b: stop.b };
}

function sampleStops(colors: readonly RgbStop[], t: number): RgbStop {
  if (colors.length === 0) return { r: WHITE.r, g: WHITE.g, b: WHITE.b };
  if (colors.length === 1) return colors[0]!;
  const unit = clamp01(t);
  const scaled = unit * (colors.length - 1);
  const low = Math.floor(scaled);
  if (low >= colors.length - 1) return colors[colors.length - 1]!;
  const high = low + 1;
  return blendRgb(colors[low]!, colors[high]!, scaled - low);
}

// ---------------------------------------------------------------------------
// Elevation normalisation
// ---------------------------------------------------------------------------

export interface ElevationScaleOptions {
  /** Lower percentile clipped to 0. Default 0.02. */
  lowClip?: number;
  /** Upper percentile clipped to 1. Default 0.98. */
  highClip?: number;
  /** 0 = linear, larger values compress high elevations more. Default 7. */
  logStrength?: number;
}

export interface ElevationScale {
  readonly low: number;
  readonly high: number;
  readonly logStrength: number;
  /** Raw elevation → normalised [0, 1] elevation. */
  toUnit(value: number): number;
  /** Normalised raw unit → log-curved [0, 1] elevation. */
  curve(unit: number): number;
}

export const DEFAULT_LOW_CLIP = 0.02;
export const DEFAULT_HIGH_CLIP = 0.98;
export const DEFAULT_LOG_STRENGTH = 7;

function quantileSorted(sorted: ArrayLike<number>, q: number): number {
  const length = sorted.length;
  if (length === 0) return Number.NaN;
  const clamped = clamp01(q);
  const position = clamped * (length - 1);
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const a = sorted[low]!;
  const b = sorted[high]!;
  return a + (b - a) * (position - low);
}

/**
 * Build a robust elevation scale from a sample of raw loss values.
 *
 * Percentile clipping removes the long heavy tails typical of Rosenbrock-like
 * landscapes; a gentle log curve then gives the low, interesting values more
 * room in the ramp and in the contour levels.
 */
export function createElevationScale(
  samples: ArrayLike<number>,
  options: ElevationScaleOptions = {},
): ElevationScale {
  let lowClip = Number.isFinite(options.lowClip) ? clamp01(options.lowClip!) : DEFAULT_LOW_CLIP;
  let highClip = Number.isFinite(options.highClip) ? clamp01(options.highClip!) : DEFAULT_HIGH_CLIP;
  if (lowClip > highClip) {
    const swap = lowClip;
    lowClip = highClip;
    highClip = swap;
  }
  const logStrength =
    Number.isFinite(options.logStrength) && options.logStrength! >= 0
      ? options.logStrength!
      : DEFAULT_LOG_STRENGTH;
  const logDenominator = logStrength > 0 ? Math.log1p(logStrength) : 1;

  let finiteCount = 0;
  const finite = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i]!;
    if (Number.isFinite(value)) finite[finiteCount++] = value;
  }

  let low = 0;
  let high = 1;
  let hasRange = false;
  if (finiteCount > 0) {
    const sorted = finite.subarray(0, finiteCount);
    sorted.sort();
    low = quantileSorted(sorted, lowClip);
    high = quantileSorted(sorted, highClip);
    hasRange = Number.isFinite(low) && Number.isFinite(high) && high > low;
  }

  const denominator = hasRange ? high - low : 0;

  const curve = (unit: number): number => {
    const clamped = clamp01(unit);
    if (logStrength <= 0) return clamped;
    return Math.log1p(logStrength * clamped) / logDenominator;
  };

  const midUnit = curve(0.5);

  return {
    low,
    high,
    logStrength,
    curve,
    toUnit(value: number): number {
      if (Number.isNaN(value)) return midUnit;
      if (value === Number.POSITIVE_INFINITY) return 1;
      if (value === Number.NEGATIVE_INFINITY) return 0;
      if (!hasRange) return midUnit;
      return curve((value - low) / denominator);
    },
  };
}

// ---------------------------------------------------------------------------
// Contour levels & marching squares
// ---------------------------------------------------------------------------

export interface ContourLevel {
  /** Elevation level in the same [0, 1] space as the elevation scale. */
  readonly value: number;
  /** True for index (stronger) contours. */
  readonly major: boolean;
}

/** Select evenly spaced interior contour levels; every `majorEvery`th is major. */
export function selectContourLevels(count = 10, majorEvery = 5): ContourLevel[] {
  const levelCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 10;
  const every = Number.isFinite(majorEvery) ? Math.max(1, Math.floor(majorEvery)) : 5;
  const levels: ContourLevel[] = [];
  for (let i = 0; i < levelCount; i++) {
    levels.push({
      value: (i + 1) / (levelCount + 1),
      major: (i + 1) % every === 0,
    });
  }
  return levels;
}

export interface ContourSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * Receives one segment per call. Coordinates are in grid space: x is the
 * (possibly fractional) column in [0, width - 1], y is the row in
 * [0, height - 1]. Row 0 is simply the first row of `values`.
 */
export type ContourSegmentSink = (
  levelIndex: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) => void;

/**
 * Marching squares over every level in one pass.
 *
 * `values` is row-major (`values[row * width + column]`) and `levels` must be
 * sorted ascending. Cells are visited once and only the levels that actually
 * cross a cell are evaluated, which keeps a 10-level trace cheap.
 */
export function traceContourLevels(
  values: ArrayLike<number>,
  width: number,
  height: number,
  levels: readonly number[],
  emit: ContourSegmentSink,
): void {
  const w = Math.floor(width);
  const h = Math.floor(height);
  if (!(w >= 2) || !(h >= 2)) return;
  const levelCount = levels.length;
  if (levelCount === 0 || values.length < w * h) return;

  for (let row = 0; row < h - 1; row++) {
    const base = row * w;
    for (let col = 0; col < w - 1; col++) {
      const index = base + col;
      const v00 = values[index]!;
      const v10 = values[index + 1]!;
      const v01 = values[index + w]!;
      const v11 = values[index + w + 1]!;

      const min = Math.min(v00, v10, v01, v11);
      const max = Math.max(v00, v10, v01, v11);
      if (!(max > min)) continue;

      // First level that is >= min.
      let lo = 0;
      let hi = levelCount;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (levels[mid]! < min) lo = mid + 1;
        else hi = mid;
      }

      for (let levelIndex = lo; levelIndex < levelCount; levelIndex++) {
        const level = levels[levelIndex]!;
        if (level >= max) break;

        let mask = 0;
        if (v00 > level) mask |= 1;
        if (v10 > level) mask |= 2;
        if (v11 > level) mask |= 4;
        if (v01 > level) mask |= 8;
        if (mask === 0 || mask === 15) continue;

        // Edge crossing positions, measured from the cell's left/bottom edges.
        const bx = (level - v00) / (v10 - v00);
        const ry = (level - v10) / (v11 - v10);
        const tx = (level - v01) / (v11 - v01);
        const ly = (level - v00) / (v01 - v00);

        switch (mask) {
          case 1:
            emit(levelIndex, col + bx, row, col, row + ly);
            break;
          case 2:
            emit(levelIndex, col + bx, row, col + 1, row + ry);
            break;
          case 3:
            emit(levelIndex, col, row + ly, col + 1, row + ry);
            break;
          case 4:
            emit(levelIndex, col + 1, row + ry, col + tx, row + 1);
            break;
          case 5: {
            // Diagonal: use the cell centre to decide how the bands connect.
            const centre = (v00 + v10 + v11 + v01) * 0.25;
            if (centre > level) {
              emit(levelIndex, col + bx, row, col + 1, row + ry);
              emit(levelIndex, col + tx, row + 1, col, row + ly);
            } else {
              emit(levelIndex, col + bx, row, col, row + ly);
              emit(levelIndex, col + 1, row + ry, col + tx, row + 1);
            }
            break;
          }
          case 6:
            emit(levelIndex, col + bx, row, col + tx, row + 1);
            break;
          case 7:
            emit(levelIndex, col, row + ly, col + tx, row + 1);
            break;
          case 8:
            emit(levelIndex, col + tx, row + 1, col, row + ly);
            break;
          case 9:
            emit(levelIndex, col + bx, row, col + tx, row + 1);
            break;
          case 10: {
            const centre = (v00 + v10 + v11 + v01) * 0.25;
            if (centre > level) {
              emit(levelIndex, col + bx, row, col, row + ly);
              emit(levelIndex, col + 1, row + ry, col + tx, row + 1);
            } else {
              emit(levelIndex, col + bx, row, col + 1, row + ry);
              emit(levelIndex, col + tx, row + 1, col, row + ly);
            }
            break;
          }
          case 11:
            emit(levelIndex, col + 1, row + ry, col + tx, row + 1);
            break;
          case 12:
            emit(levelIndex, col, row + ly, col + 1, row + ry);
            break;
          case 13:
            emit(levelIndex, col + bx, row, col + 1, row + ry);
            break;
          case 14:
            emit(levelIndex, col + bx, row, col, row + ly);
            break;
          default:
            break;
        }
      }
    }
  }
}

/** Convenience wrapper: extract the segments of a single level. */
export function extractContourSegments(
  values: ArrayLike<number>,
  width: number,
  height: number,
  level: number,
): ContourSegment[] {
  const segments: ContourSegment[] = [];
  if (!Number.isFinite(level)) return segments;
  traceContourLevels(values, width, height, [level], (_levelIndex, x1, y1, x2, y2) => {
    segments.push({ x1, y1, x2, y2 });
  });
  return segments;
}

// ---------------------------------------------------------------------------
// Hillshade
// ---------------------------------------------------------------------------

export interface HillshadeOptions {
  /** Light azimuth in degrees, clockwise from north. Default 315 (northwest). */
  azimuth?: number;
  /** Light altitude above the horizon in degrees. Default 40. */
  altitude?: number;
  /** Vertical exaggeration applied to normalised slopes. Default 1. */
  exaggeration?: number;
}

export interface HillshadeLight {
  readonly east: number;
  readonly north: number;
  readonly up: number;
  readonly flat: number;
}

export const DEFAULT_LIGHT_AZIMUTH = 315;
export const DEFAULT_LIGHT_ALTITUDE = 40;
export const DEFAULT_LIGHT_EXAGGERATION = 1;

/** Precompute the light vector from northeast/northwest style azimuth options. */
export function createHillshadeLight(options: HillshadeOptions = {}): HillshadeLight {
  const azimuth = Number.isFinite(options.azimuth) ? options.azimuth! : DEFAULT_LIGHT_AZIMUTH;
  const altitude = Number.isFinite(options.altitude)
    ? Math.min(90, Math.max(0, options.altitude!))
    : DEFAULT_LIGHT_ALTITUDE;
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  const alt = radians(altitude);
  const az = radians(azimuth);
  const cosAltitude = Math.cos(alt);
  const up = Math.sin(alt);
  return {
    east: cosAltitude * Math.sin(az),
    north: cosAltitude * Math.cos(az),
    up,
    flat: up,
  };
}

/**
 * Darkening in [0, 1] for a surface with gradient (gx, gy) — gx east, gy
 * north — against a light vector. Slopes facing away from the light darken;
 * slopes facing it and flat ground stay at 0.
 */
export function slopeShade(
  gx: number,
  gy: number,
  gradientScale: number,
  light: HillshadeLight,
  exaggeration = DEFAULT_LIGHT_EXAGGERATION,
): number {
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return 0;
  if (!(gradientScale > 0) || !Number.isFinite(gradientScale)) return 0;
  if (!(light.flat > 0)) return 0;
  const scale = Math.max(0, exaggeration);
  const nx = -(gx / gradientScale) * scale;
  const ny = -(gy / gradientScale) * scale;
  const inverseLength = 1 / Math.sqrt(nx * nx + ny * ny + 1);
  const illumination = (nx * light.east + ny * light.north + light.up) * inverseLength;
  const darkness = (light.flat - illumination) / light.flat;
  if (darkness <= 0) return 0;
  if (darkness >= 1) return 1;
  return darkness;
}

/**
 * Convenience wrapper around `slopeShade` that builds the light from options.
 * `gradientScale` normalises raw gradient magnitudes (e.g. a robust percentile).
 */
export function hillshadeDarkness(
  gx: number,
  gy: number,
  gradientScale: number,
  options: HillshadeOptions = {},
): number {
  const light = createHillshadeLight(options);
  return slopeShade(
    gx,
    gy,
    gradientScale,
    light,
    options.exaggeration ?? DEFAULT_LIGHT_EXAGGERATION,
  );
}

export interface HillshadeRaster {
  readonly width: number;
  readonly height: number;
  /** RGBA bytes, row-major, top row first. Alpha encodes shading strength. */
  readonly data: Uint8ClampedArray;
}

/** How much of the palette shade alpha is used at the deepest shadow. */
export const HILLSHADE_STRENGTH = 0.8;
/** Gradient percentile used as the "full slope" reference. */
export const HILLSHADE_SLOPE_PERCENTILE = 0.8;

function safeGridSize(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.max(2, Math.floor(value));
}

function domainSamplers(
  domain: Domain,
  width: number,
  height: number,
): { xs: Float64Array; ys: Float64Array } {
  const xs = new Float64Array(width);
  const ys = new Float64Array(height);
  const xSpan = domain.xMax - domain.xMin;
  const ySpan = domain.yMax - domain.yMin;
  for (let col = 0; col < width; col++) {
    xs[col] = xSpan === 0 ? domain.xMin : domain.xMin + (col / (width - 1)) * xSpan;
  }
  for (let row = 0; row < height; row++) {
    // Row 0 is the top row (canvas / ImageData order), so y runs from max to min.
    ys[row] = ySpan === 0 ? domain.yMax : domain.yMax - (row / (height - 1)) * ySpan;
  }
  return { xs, ys };
}

/** Raw normalised elevation grid plus its RGBA colour ramp raster. */
export interface ElevationRaster {
  readonly width: number;
  readonly height: number;
  /** RGBA bytes, row-major, top row first. */
  readonly data: Uint8ClampedArray;
  /** Log-curved elevation in [0, 1], row-major, top row first. */
  readonly elevation: Float32Array;
  readonly scale: ElevationScale;
}

const ELEVATION_LUT_SIZE = 4096;

/**
 * Rasterise the elevation fill at `width` × `height` pixels. Pure aside from
 * using the landscape callbacks, so it can be exercised in Node.
 */
export function buildElevationRaster(
  landscape: Landscape,
  width: number,
  height: number,
  palette: TerrainPalette,
): ElevationRaster {
  const w = safeGridSize(width);
  const h = safeGridSize(height);
  const pixelCount = w * h;
  const { domain } = landscape;
  const { xs, ys } = domainSamplers(domain, w, h);

  const raw = new Float64Array(pixelCount);
  let cursor = 0;
  for (let row = 0; row < h; row++) {
    const y = ys[row]!;
    for (let col = 0; col < w; col++) {
      raw[cursor++] = landscape.value(xs[col]!, y);
    }
  }

  // Probability-ish subsample for percentile clipping: sorting ~16k values is
  // cheap and plenty for a stable low/high cut.
  const stride = Math.max(1, Math.ceil(pixelCount / 16384));
  const sampleCount = Math.ceil(pixelCount / stride);
  const samples = new Float64Array(sampleCount);
  let sampleIndex = 0;
  for (let i = 0; i < pixelCount; i += stride) {
    samples[sampleIndex++] = raw[i]!;
  }
  const scale = createElevationScale(samples);

  // Precompute the log curve and the colour ramp together. This keeps the hot
  // pixel loop free of Math.log calls and per-pixel ramp searching.
  const stops = parseElevationStops(palette.elevation);
  const tLut = new Float32Array(ELEVATION_LUT_SIZE);
  const colourLut = new Uint8Array(ELEVATION_LUT_SIZE * 3);
  for (let i = 0; i < ELEVATION_LUT_SIZE; i++) {
    const unit = i / (ELEVATION_LUT_SIZE - 1);
    const curved = scale.curve(unit);
    tLut[i] = curved;
    const colour = sampleStops(stops, curved);
    colourLut[i * 3] = colour.r;
    colourLut[i * 3 + 1] = colour.g;
    colourLut[i * 3 + 2] = colour.b;
  }

  const elevation = new Float32Array(pixelCount);
  const data = new Uint8ClampedArray(pixelCount * 4);
  const low = scale.low;
  const span = scale.high - scale.low;
  const hasRange = span > 0 && Number.isFinite(span);
  const invSpan = hasRange ? 1 / span : 0;
  let byte = 0;
  for (let i = 0; i < pixelCount; i++) {
    const value = raw[i]!;
    let unit = 0.5;
    if (value === Number.POSITIVE_INFINITY) unit = 1;
    else if (value === Number.NEGATIVE_INFINITY) unit = 0;
    else if (!Number.isNaN(value) && hasRange) {
      unit = (value - low) * invSpan;
      if (unit < 0) unit = 0;
      else if (unit > 1) unit = 1;
    }
    const lutIndex = Math.min(
      ELEVATION_LUT_SIZE - 1,
      Math.max(0, Math.round(unit * (ELEVATION_LUT_SIZE - 1))),
    );
    elevation[i] = tLut[lutIndex]!;
    const colourIndex = lutIndex * 3;
    data[byte++] = colourLut[colourIndex]!;
    data[byte++] = colourLut[colourIndex + 1]!;
    data[byte++] = colourLut[colourIndex + 2]!;
    data[byte++] = 255;
  }

  return { width: w, height: h, data, elevation, scale };
}

/**
 * Build the translucent hillshade overlay at `width` × `height`. Uses the
 * analytic landscape gradient, normalised by a robust percentile, and a
 * northwest light. The raster is intentionally small; the caller scales it
 * smoothly before drawing contours on top.
 */
export function buildHillshadeRaster(
  landscape: Landscape,
  width: number,
  height: number,
  palette: TerrainPalette,
): HillshadeRaster {
  const w = safeGridSize(width);
  const h = safeGridSize(height);
  const pixelCount = w * h;
  const data = new Uint8ClampedArray(pixelCount * 4);

  const shade = parseColor(palette.shade);
  if (!shade || shade.a <= 0) return { width: w, height: h, data };

  const { domain } = landscape;
  const { xs, ys } = domainSamplers(domain, w, h);
  const gx = new Float32Array(pixelCount);
  const gy = new Float32Array(pixelCount);

  const sampleStride = Math.max(1, Math.ceil(pixelCount / 16384));
  const magnitudes = new Float32Array(Math.ceil(pixelCount / sampleStride));
  let magnitudeCount = 0;
  let cursor = 0;
  for (let row = 0; row < h; row++) {
    const y = ys[row]!;
    for (let col = 0; col < w; col++) {
      const gradient = landscape.gradient(xs[col]!, y);
      gx[cursor] = gradient.x;
      gy[cursor] = gradient.y;
      if (cursor % sampleStride === 0) {
        const magnitude = Math.hypot(gradient.x, gradient.y);
        if (Number.isFinite(magnitude) && magnitude > 0) {
          magnitudes[magnitudeCount++] = magnitude;
        }
      }
      cursor++;
    }
  }

  let gradientScale = 0;
  if (magnitudeCount > 0) {
    const sorted = magnitudes.subarray(0, magnitudeCount);
    sorted.sort();
    gradientScale = quantileSorted(sorted, HILLSHADE_SLOPE_PERCENTILE);
  }
  if (!(gradientScale > 0) || !Number.isFinite(gradientScale)) {
    return { width: w, height: h, data };
  }

  const light = createHillshadeLight();
  const opacity = clamp01(shade.a) * HILLSHADE_STRENGTH;
  let byte = 0;
  for (let i = 0; i < pixelCount; i++) {
    const darkness = slopeShade(gx[i]!, gy[i]!, gradientScale, light);
    const alpha = Math.round(clamp01(darkness * opacity) * 255);
    if (alpha > 0) {
      data[byte] = shade.r;
      data[byte + 1] = shade.g;
      data[byte + 2] = shade.b;
      data[byte + 3] = alpha;
    }
    byte += 4;
  }

  return { width: w, height: h, data };
}

// ---------------------------------------------------------------------------
// Canvas orchestration
// ---------------------------------------------------------------------------

const MAX_PIXEL_RATIO = 3;
const CONTOUR_LEVEL_COUNT = 10;
const CONTOUR_MAJOR_EVERY = 5;

// CPU budget for the raster layers. At the app's usual ~760×570 CSS this keeps
// colour and hillshade nicely detailed while staying fast on modest machines.
const RASTER_MAX_PIXELS = 300_000;
const RASTER_MAX_DIMENSION = 1000;
const RASTER_DETAIL = 1.5;
const SHADE_MAX_PIXELS = 90_000;
const SHADE_MAX_DIMENSION = 520;

/** Choose the colour-ramp raster size for a CSS size and device pixel ratio. */
export function chooseRasterSize(
  cssWidth: number,
  cssHeight: number,
  pixelRatio: number,
): { width: number; height: number } {
  const w = Math.max(0, Number.isFinite(cssWidth) ? cssWidth : 0);
  const h = Math.max(0, Number.isFinite(cssHeight) ? cssHeight : 0);
  const area = w * h;
  const longest = Math.max(w, h);
  if (area <= 0 || longest <= 0) return { width: 2, height: 2 };
  const dpr = Number.isFinite(pixelRatio) ? Math.max(1, pixelRatio) : 1;
  let scale = Math.min(dpr, RASTER_DETAIL);
  if (longest * scale > RASTER_MAX_DIMENSION) scale = RASTER_MAX_DIMENSION / longest;
  if (area * scale * scale > RASTER_MAX_PIXELS) scale = Math.sqrt(RASTER_MAX_PIXELS / area);
  return {
    width: Math.max(2, Math.round(w * scale)),
    height: Math.max(2, Math.round(h * scale)),
  };
}

/** Choose the smaller hillshade overlay size; it is smoothed when drawn. */
export function chooseHillshadeSize(
  cssWidth: number,
  cssHeight: number,
  pixelRatio: number,
): { width: number; height: number } {
  const w = Math.max(0, Number.isFinite(cssWidth) ? cssWidth : 0);
  const h = Math.max(0, Number.isFinite(cssHeight) ? cssHeight : 0);
  const area = w * h;
  const longest = Math.max(w, h);
  if (area <= 0 || longest <= 0) return { width: 2, height: 2 };
  const dpr = Number.isFinite(pixelRatio) ? Math.max(1, pixelRatio) : 1;
  let scale = Math.min(dpr, 1);
  if (longest * scale > SHADE_MAX_DIMENSION) scale = SHADE_MAX_DIMENSION / longest;
  if (area * scale * scale > SHADE_MAX_PIXELS) scale = Math.sqrt(SHADE_MAX_PIXELS / area);
  return {
    width: Math.max(2, Math.round(w * scale)),
    height: Math.max(2, Math.round(h * scale)),
  };
}

function drawRgbaLayer(
  target: CanvasRenderingContext2D,
  scratch: HTMLCanvasElement,
  width: number,
  height: number,
  data: Uint8ClampedArray,
  targetWidth: number,
  targetHeight: number,
): boolean {
  scratch.width = width;
  scratch.height = height;
  const scratchContext = scratch.getContext("2d");
  if (!scratchContext) return false;
  const image = scratchContext.createImageData(width, height);
  image.data.set(data);
  scratchContext.putImageData(image, 0, 0);
  target.drawImage(scratch, 0, 0, targetWidth, targetHeight);
  return true;
}

/**
 * Render the landscape into a new canvas of intrinsic size
 * `width * pixelRatio` × `height * pixelRatio`. The background should fill the
 * whole rectangle, with no margins, labels, markers, or trails.
 */
export function renderTerrain(landscape: Landscape, options: TerrainOptions): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const dpr = Number.isFinite(options.pixelRatio)
    ? Math.min(MAX_PIXEL_RATIO, Math.max(1, options.pixelRatio))
    : 1;
  const cssWidth = Number.isFinite(options.width) ? Math.max(0, options.width) : 0;
  const cssHeight = Number.isFinite(options.height) ? Math.max(0, options.height) : 0;
  const intrinsicWidth = Math.max(1, Math.round(cssWidth * dpr));
  const intrinsicHeight = Math.max(1, Math.round(cssHeight * dpr));

  canvas.width = intrinsicWidth;
  canvas.height = intrinsicHeight;
  const context = canvas.getContext("2d");
  if (!context) return canvas;

  // Paper underlay: covers degenerate sizes and any edge gapping during scaling.
  context.fillStyle = parseColor(options.palette.paper) ? options.palette.paper : "#ffffff";
  context.fillRect(0, 0, intrinsicWidth, intrinsicHeight);

  // Tiny or zero-sized targets: a valid paper-coloured canvas is the graceful
  // answer; there is no meaningful map to draw.
  if (cssWidth < 1 || cssHeight < 1) return canvas;

  const rasterSize = chooseRasterSize(cssWidth, cssHeight, dpr);
  const elevation = buildElevationRaster(
    landscape,
    rasterSize.width,
    rasterSize.height,
    options.palette,
  );

  const scratch = document.createElement("canvas");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  drawRgbaLayer(
    context,
    scratch,
    elevation.width,
    elevation.height,
    elevation.data,
    intrinsicWidth,
    intrinsicHeight,
  );

  // Hillshade overlay (skipped entirely when the palette has no shade alpha).
  const shade = parseColor(options.palette.shade);
  if (shade && shade.a > 0) {
    const shadeSize = chooseHillshadeSize(cssWidth, cssHeight, dpr);
    const hillshade = buildHillshadeRaster(
      landscape,
      shadeSize.width,
      shadeSize.height,
      options.palette,
    );
    drawRgbaLayer(
      context,
      scratch,
      hillshade.width,
      hillshade.height,
      hillshade.data,
      intrinsicWidth,
      intrinsicHeight,
    );
  }

  // Vector contours at full device resolution.
  const levels = selectContourLevels(CONTOUR_LEVEL_COUNT, CONTOUR_MAJOR_EVERY);
  const levelValues = levels.map((level) => level.value);
  const minorPath = new Path2D();
  const majorPath = new Path2D();
  const gridWidth = elevation.width;
  const gridHeight = elevation.height;
  const scaleX = intrinsicWidth / (gridWidth - 1);
  const scaleY = intrinsicHeight / (gridHeight - 1);

  traceContourLevels(
    elevation.elevation,
    gridWidth,
    gridHeight,
    levelValues,
    (levelIndex, x1, y1, x2, y2) => {
      const level = levels[levelIndex];
      if (!level) return;
      const path = level.major ? majorPath : minorPath;
      path.moveTo(x1 * scaleX, y1 * scaleY);
      path.lineTo(x2 * scaleX, y2 * scaleY);
    },
  );

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = options.palette.contour;
  context.lineWidth = Math.max(0.75, 0.8 * dpr);
  context.stroke(minorPath);
  context.strokeStyle = options.palette.contourMajor;
  context.lineWidth = Math.max(1.25, 1.6 * dpr);
  context.stroke(majorPath);
  context.restore();

  return canvas;
}
