import { describe, expect, it } from "vitest";
import type { Domain, Landscape } from "../core/types";
import {
  buildElevationRaster,
  buildHillshadeRaster,
  chooseRasterSize,
  createElevationScale,
  createProjection,
  extractContourSegments,
  hillshadeDarkness,
  parseColor,
  sampleElevationRamp,
  selectContourLevels,
  type TerrainPalette,
  traceContourLevels,
} from "./terrain";

const PALETTE: TerrainPalette = {
  paper: "#f4efe2",
  elevation: ["#e8e6d4", "#d7d8b4", "#c3b98a", "#a98d5f", "#7a5c3e"],
  contour: "rgba(70, 55, 35, 0.35)",
  contourMajor: "rgba(70, 55, 35, 0.65)",
  shade: "rgba(23, 40, 32, 0.14)",
};

const DEFAULT_DOMAIN: Domain = { xMin: -2, xMax: 2, yMin: -2, yMax: 2 };

function makeLandscape(kind: "bowl" | "flat", domain: Domain = DEFAULT_DOMAIN): Landscape {
  const common = {
    id: "bowl" as const,
    name: kind === "flat" ? "Flat" : "Bowl",
    tagline: "test terrain",
    formula: "f(x, y) = x² + y²",
    feature: "a friendly minimum",
    domain,
    start: { x: 1, y: 1 },
    defaultLearningRate: 0.1,
  };
  if (kind === "flat") {
    return {
      ...common,
      value: () => 4,
      gradient: () => ({ x: 0, y: 0 }),
    };
  }
  return {
    ...common,
    value: (x, y) => x * x + y * y,
    gradient: (x, y) => ({ x: 2 * x, y: 2 * y }),
  };
}

describe("createProjection", () => {
  const domain: Domain = { xMin: -2, xMax: 2, yMin: -1, yMax: 3 };
  const projection = createProjection(domain, 400, 300);

  it("maps the domain corners to the canvas corners and inverts y", () => {
    expect(projection.toCanvas({ x: domain.xMin, y: domain.yMin })).toEqual({ x: 0, y: 300 });
    expect(projection.toCanvas({ x: domain.xMax, y: domain.yMax })).toEqual({ x: 400, y: 0 });
    expect(projection.toCanvas({ x: 0, y: 1 })).toEqual({ x: 200, y: 150 });
    // Higher y must be higher on screen.
    expect(projection.toCanvas({ x: 0, y: 2 }).y).toBeLessThan(
      projection.toCanvas({ x: 0, y: 0 }).y,
    );
  });

  it("maps canvas corners back into the domain", () => {
    expect(projection.toDomain({ x: 0, y: 300 })).toEqual({ x: -2, y: -1 });
    expect(projection.toDomain({ x: 400, y: 0 })).toEqual({ x: 2, y: 3 });
  });

  it("round-trips points", () => {
    for (const point of [
      { x: -1.7, y: 2.4 },
      { x: 0.25, y: -0.5 },
      { x: 1.9, y: 0.1 },
    ]) {
      const canvasPoint = projection.toCanvas(point);
      const back = projection.toDomain(canvasPoint);
      expect(back.x).toBeCloseTo(point.x, 10);
      expect(back.y).toBeCloseTo(point.y, 10);
      const again = projection.toCanvas(projection.toDomain(canvasPoint));
      expect(again.x).toBeCloseTo(canvasPoint.x, 10);
      expect(again.y).toBeCloseTo(canvasPoint.y, 10);
    }
  });

  it("does not produce NaN for a collapsed domain", () => {
    const collapsed = createProjection({ xMin: 3, xMax: 3, yMin: 1, yMax: 1 }, 200, 100);
    const canvasPoint = collapsed.toCanvas({ x: 4, y: 4 });
    const domainPoint = collapsed.toDomain(canvasPoint);
    expect(Number.isFinite(canvasPoint.x)).toBe(true);
    expect(Number.isFinite(canvasPoint.y)).toBe(true);
    expect(Number.isFinite(domainPoint.x)).toBe(true);
    expect(Number.isFinite(domainPoint.y)).toBe(true);
  });
});

describe("colour helpers", () => {
  it("parses hex and rgb/rgba notation", () => {
    expect(parseColor("#abc")).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(parseColor("#112233")).toEqual({ r: 17, g: 34, b: 51, a: 1 });
    expect(parseColor("#11223380")).toEqual({ r: 17, g: 34, b: 51, a: 128 / 255 });
    expect(parseColor("rgba(23, 40, 32, 0.14)")).toEqual({ r: 23, g: 40, b: 32, a: 0.14 });
    expect(parseColor("rgb(255 0 0 / 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseColor("rgb(100%, 0%, 50%)")).toEqual({ r: 255, g: 0, b: 127.5, a: 1 });
  });

  it("rejects malformed colours", () => {
    expect(parseColor("hsl(10 20% 30%)")).toBeNull();
    expect(parseColor("#12")).toBeNull();
    expect(parseColor("rgba(1, 2)")).toBeNull();
    expect(parseColor("")).toBeNull();
  });

  it("samples an evenly spaced elevation ramp", () => {
    expect(sampleElevationRamp(["#000000", "#ffffff"], 0)).toEqual({ r: 0, g: 0, b: 0 });
    expect(sampleElevationRamp(["#000000", "#ffffff"], 1)).toEqual({ r: 255, g: 255, b: 255 });
    expect(sampleElevationRamp(["#000000", "#ffffff"], 0.5)).toEqual({ r: 128, g: 128, b: 128 });
    // Stops are spaced evenly: 0.25 is halfway between the first two.
    expect(sampleElevationRamp(["#ff0000", "#00ff00", "#0000ff"], 0.25)).toEqual({
      r: 128,
      g: 128,
      b: 0,
    });
    expect(sampleElevationRamp(["#ff0000", "#00ff00", "#0000ff"], 0.75)).toEqual({
      r: 0,
      g: 128,
      b: 128,
    });
  });

  it("clamps ramp parameter and tolerates short ramps", () => {
    const stops = ["#102030", "#405060"];
    expect(sampleElevationRamp(stops, -2)).toEqual({ r: 16, g: 32, b: 48 });
    expect(sampleElevationRamp(stops, 3)).toEqual({ r: 64, g: 80, b: 96 });
    expect(sampleElevationRamp(["#123456"], 0.4)).toEqual({ r: 18, g: 52, b: 86 });
  });
});

describe("createElevationScale", () => {
  it("clips at the requested percentiles and normalises linearly", () => {
    // Ten samples: the 20th percentile is 1.8, the 80th is 7.2.
    const samples = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const scale = createElevationScale(samples, {
      lowClip: 0.2,
      highClip: 0.8,
      logStrength: 0,
    });
    expect(scale.low).toBeCloseTo(1.8, 12);
    expect(scale.high).toBeCloseTo(7.2, 12);
    expect(scale.toUnit(1.8)).toBeCloseTo(0, 12);
    expect(scale.toUnit(4.5)).toBeCloseTo(0.5, 12);
    expect(scale.toUnit(7.2)).toBeCloseTo(1, 12);
    expect(scale.toUnit(-100)).toBe(0);
    expect(scale.toUnit(100)).toBe(1);
  });

  it("uses the default 2%–98% clipping for heavy tails", () => {
    const samples = [...Array.from({ length: 100 }, (_, index) => index), 10_000];
    const scale = createElevationScale(samples);
    // The huge outlier must not stretch the usable range past the 98th percentile.
    expect(scale.high).toBeLessThan(100);
    expect(scale.high).toBeGreaterThan(90);
    expect(scale.low).toBeLessThan(5);
    expect(scale.toUnit(10_000)).toBe(1);
  });

  it("curves values upward near the low end with a gentle log mapping", () => {
    const scale = createElevationScale([0, 100], {
      lowClip: 0,
      highClip: 1,
      logStrength: 8,
    });
    const expected = Math.log1p(8 * 0.5) / Math.log1p(8);
    expect(scale.toUnit(50)).toBeCloseTo(expected, 12);
    expect(scale.toUnit(50)).toBeGreaterThan(0.5);
    expect(scale.curve(0)).toBe(0);
    expect(scale.curve(1)).toBeCloseTo(1, 12);
    expect(scale.curve(0.25)).toBeGreaterThan(0.25);
  });

  it("ignores non-finite samples and handles degenerate ranges", () => {
    const scale = createElevationScale([Number.NaN, 1, 2, 3, Number.POSITIVE_INFINITY], {
      lowClip: 0,
      highClip: 1,
      logStrength: 0,
    });
    expect(scale.low).toBe(1);
    expect(scale.high).toBe(3);
    expect(scale.toUnit(Number.NaN)).toBeCloseTo(scale.curve(0.5), 12);
    expect(scale.toUnit(Number.POSITIVE_INFINITY)).toBe(1);
    expect(scale.toUnit(Number.NEGATIVE_INFINITY)).toBe(0);

    const constant = createElevationScale([5, 5, 5, 5], { logStrength: 0 });
    expect(constant.low).toBe(5);
    expect(constant.high).toBe(5);
    const unit = constant.toUnit(5);
    expect(Number.isFinite(unit)).toBe(true);
    expect(unit).toBeGreaterThanOrEqual(0);
    expect(unit).toBeLessThanOrEqual(1);

    const empty = createElevationScale([]);
    expect(Number.isFinite(empty.toUnit(1))).toBe(true);
  });
});

describe("selectContourLevels", () => {
  it("returns ten ordered interior levels with every fifth one major", () => {
    const levels = selectContourLevels();
    expect(levels).toHaveLength(10);
    expect(levels.map((level) => level.major)).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      true,
    ]);
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i]!;
      expect(level.value).toBeCloseTo((i + 1) / 11, 12);
      expect(level.value).toBeGreaterThan(0);
      expect(level.value).toBeLessThan(1);
      if (i > 0) expect(level.value).toBeGreaterThan(levels[i - 1]!.value);
    }
  });

  it("supports a custom count and major interval", () => {
    const levels = selectContourLevels(6, 4);
    expect(levels).toHaveLength(6);
    expect(levels.map((level) => level.major)).toEqual([false, false, false, true, false, false]);
  });
});

describe("marching squares contours", () => {
  it("places segments on a known linear field", () => {
    const width = 9;
    const height = 9;
    const values = new Float32Array(width * height);
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        values[row * width + col] = col + row;
      }
    }
    const level = 3.5;
    const segments = extractContourSegments(values, width, height, level);
    expect(segments).toHaveLength(7);
    for (const segment of segments) {
      for (const [x, y] of [
        [segment.x1, segment.y1],
        [segment.x2, segment.y2],
      ] as const) {
        expect(x + y).toBeCloseTo(level, 10);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width - 1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height - 1);
      }
    }
  });

  it("stays in bounds on a radial field and produces none outside the range", () => {
    const width = 17;
    const height = 17;
    const values = new Float32Array(width * height);
    for (let row = 0; row < height; row++) {
      const y = -2 + (4 * row) / (height - 1);
      for (let col = 0; col < width; col++) {
        const x = -2 + (4 * col) / (width - 1);
        values[row * width + col] = x * x + y * y;
      }
    }
    const segments = extractContourSegments(values, width, height, 1);
    expect(segments.length).toBeGreaterThan(8);
    for (const segment of segments) {
      for (const [x, y] of [
        [segment.x1, segment.y1],
        [segment.x2, segment.y2],
      ] as const) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width - 1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height - 1);
        // Samples are 0.25 apart, so a level-1 crossing is near the unit circle.
        const dx = -2 + (4 * x) / (width - 1);
        const dy = -2 + (4 * y) / (height - 1);
        expect(Math.hypot(dx, dy)).toBeCloseTo(1, 1);
      }
    }
    expect(extractContourSegments(values, width, height, 100)).toHaveLength(0);
    expect(extractContourSegments(values, width, height, -1)).toHaveLength(0);
  });

  it("can trace several levels in one pass", () => {
    const width = 21;
    const height = 21;
    const values = new Float32Array(width * height);
    for (let row = 0; row < height; row++) {
      const y = -1 + (2 * row) / (height - 1);
      for (let col = 0; col < width; col++) {
        const x = -1 + (2 * col) / (width - 1);
        values[row * width + col] = x * x + y * y;
      }
    }
    const levels = selectContourLevels(5, 5).map((level) => level.value);
    const singlePass: number[] = levels.map(() => 0);
    traceContourLevels(values, width, height, levels, (levelIndex) => {
      singlePass[levelIndex] = (singlePass[levelIndex] ?? 0) + 1;
    });
    for (let i = 0; i < levels.length; i++) {
      expect(singlePass[i]).toBe(extractContourSegments(values, width, height, levels[i]!).length);
    }
  });

  it("resolves the saddle ambiguity using the cell centre", () => {
    // 2×2 field: high bottom-left and top-right-ish, low in the other corners.
    const values = new Float32Array([2, 0, 0, 1]);
    const segments = extractContourSegments(values, 2, 2, 0.5);
    expect(segments).toHaveLength(2);
    const endpoints = segments.map((segment) =>
      [segment.x1, segment.y1, segment.x2, segment.y2].map((value) => Number(value.toFixed(6))),
    );
    expect(endpoints).toEqual([
      [0.75, 0, 1, 0.5],
      [0.5, 1, 0, 0.75],
    ]);
  });
});

describe("hillshade", () => {
  it("keeps flat ground bright and darkens slopes facing away from the light", () => {
    expect(hillshadeDarkness(0, 0, 1)).toBe(0);
    // Gradient toward the northwest means the surface faces northwest (lit).
    expect(hillshadeDarkness(1, -1, 1)).toBe(0);
    // Gradient toward the southeast means the surface faces southeast (shaded).
    const shaded = hillshadeDarkness(-1, 1, 1);
    expect(shaded).toBeGreaterThan(0);
    expect(shaded).toBeLessThanOrEqual(1);
  });

  it("is scale invariant and bounded for extreme gradients", () => {
    expect(hillshadeDarkness(2, -2, 2)).toBeCloseTo(hillshadeDarkness(1, -1, 1), 12);
    expect(hillshadeDarkness(-4, 4, 2)).toBeCloseTo(hillshadeDarkness(-1, 1, 1), 12);
    const extreme = hillshadeDarkness(-1e9, 1e9, 1);
    expect(extreme).toBeGreaterThanOrEqual(0);
    expect(extreme).toBeLessThanOrEqual(1);
    expect(hillshadeDarkness(5, 5, 0)).toBe(0);
    expect(hillshadeDarkness(Number.NaN, 5, 1)).toBe(0);
  });

  it("respects a custom light azimuth", () => {
    // Facing northwest is lit under the default northwest light, but shaded
    // once the light swings around to the southeast.
    expect(hillshadeDarkness(1, -1, 1)).toBe(0);
    expect(hillshadeDarkness(1, -1, 1, { azimuth: 135 })).toBeGreaterThan(0);
  });
});

describe("raster helpers", () => {
  it("builds a deterministic RGBA elevation raster", () => {
    const landscape = makeLandscape("bowl");
    const first = buildElevationRaster(landscape, 32, 24, PALETTE);
    const second = buildElevationRaster(landscape, 32, 24, PALETTE);
    expect(first.width).toBe(32);
    expect(first.height).toBe(24);
    expect(first.data).toHaveLength(32 * 24 * 4);
    expect(first.elevation).toHaveLength(32 * 24);
    expect(Array.from(first.data)).toEqual(Array.from(second.data));
    for (let i = 0; i < first.elevation.length; i++) {
      const value = first.elevation[i]!;
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(first.data[i * 4 + 3]).toBe(255);
    }
  });

  it("fills a flat landscape with one stable ramp colour", () => {
    const raster = buildElevationRaster(makeLandscape("flat"), 12, 9, PALETTE);
    const [r, g, b, a] = raster.data.slice(0, 4);
    expect(a).toBe(255);
    for (let i = 0; i < raster.data.length; i += 4) {
      expect(raster.data[i]).toBe(r);
      expect(raster.data[i + 1]).toBe(g);
      expect(raster.data[i + 2]).toBe(b);
      expect(raster.data[i + 3]).toBe(255);
    }
    // The fixed elevation must map to a sane mid-ramp colour (not black/white).
    expect(r! + g! + b!).toBeGreaterThan(100);
    expect(r! + g! + b!).toBeLessThan(720);
  });

  it("builds a soft, bounded hillshade overlay", () => {
    const shade = parseColor(PALETTE.shade)!;
    const bowl = buildHillshadeRaster(makeLandscape("bowl"), 28, 20, PALETTE);
    expect(bowl.data).toHaveLength(28 * 20 * 4);
    let shadedPixels = 0;
    let maxAlpha = 0;
    for (let i = 0; i < bowl.data.length; i += 4) {
      const alpha = bowl.data[i + 3]!;
      if (alpha > 0) {
        shadedPixels++;
        maxAlpha = Math.max(maxAlpha, alpha);
        expect(bowl.data[i]).toBe(shade.r);
        expect(bowl.data[i + 1]).toBe(shade.g);
        expect(bowl.data[i + 2]).toBe(shade.b);
      }
    }
    expect(shadedPixels).toBeGreaterThan(0);
    expect(maxAlpha).toBeGreaterThan(0);
    // Never opaque: the palette alpha is respected and then softened.
    expect(maxAlpha).toBeLessThanOrEqual(Math.round(shade.a * 255));
    expect(maxAlpha).toBeLessThan(255);
  });

  it("omits shading for flat terrain and transparent palettes", () => {
    const flat = buildHillshadeRaster(makeLandscape("flat"), 16, 12, PALETTE);
    for (let i = 3; i < flat.data.length; i += 4) expect(flat.data[i]).toBe(0);

    const transparentPalette: TerrainPalette = { ...PALETTE, shade: "rgba(0, 0, 0, 0)" };
    const bowl = buildHillshadeRaster(makeLandscape("bowl"), 16, 12, transparentPalette);
    for (let i = 3; i < bowl.data.length; i += 4) expect(bowl.data[i]).toBe(0);
  });

  it("keeps the raster budget under control for large sizes", () => {
    const small = chooseRasterSize(760, 570, 2);
    expect(small.width).toBeGreaterThan(300);
    expect(small.height).toBeGreaterThan(200);
    const huge = chooseRasterSize(4000, 3000, 3);
    expect(huge.width).toBeLessThanOrEqual(1000);
    expect(huge.height).toBeLessThanOrEqual(1000);
    expect(huge.width * huge.height).toBeLessThanOrEqual(300_000);
    expect(chooseRasterSize(0, 0, 2)).toEqual({ width: 2, height: 2 });
  });
});
