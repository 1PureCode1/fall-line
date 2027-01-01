import { describe, expect, it } from "vitest";
import { getLandscape, LANDSCAPES } from "./landscapes";
import type { Landscape, LandscapeId, Vec2 } from "./types";

const LANDSCAPE_ORDER: readonly LandscapeId[] = ["bowl", "saddle", "ravine", "pockets", "ripples"];

const FINITE_DIFFERENCE_STEP = 1e-5;

/**
 * Points that exercise each surface, including its starting point and (where
 * useful) its minima. Every probe lies inside the landscape's domain.
 */
const GRADIENT_PROBES: Record<LandscapeId, ReadonlyArray<readonly [number, number]>> = {
  bowl: [
    [0, 0],
    [1, 1],
    [-2.5, 1.8],
    [2.2, 1.6],
    [2.9, -2.2],
  ],
  saddle: [
    [0, 0],
    [1.7, 0.2],
    [-2.3, 1.7],
    [2.3, -1.7],
    [0.6, -0.9],
    [0, Math.SQRT2],
  ],
  ravine: [
    [1, 1],
    [-1.2, 1],
    [0, 0],
    [0.5, 0.25],
    [1.8, 1.7],
    [-1.8, -0.8],
  ],
  pockets: [
    [0, 0],
    [3, 2],
    [-2.805118, 3.131312],
    [-3.77931, -3.283186],
    [3.584428, -1.848126],
    [4.5, 3.5],
    [-4.5, -3.5],
    [1.2, -2.4],
  ],
  ripples: [
    [0, 0],
    [2.4, 1.6],
    [-2.5, 1.9],
    [1.1, -1.3],
    [2.9, 2.2],
    [-1.4, 0.8],
    [0.75, 1.25],
    [-2.9, -2.2],
  ],
};

/**
 * Absolute tolerances for central differences. Ravine and Pockets have large
 * third derivatives and big function values, so their truncation and
 * cancellation error is larger than the near-quadratic Bowl and Saddle.
 */
const GRADIENT_TOLERANCES: Record<LandscapeId, number> = {
  bowl: 1e-8,
  saddle: 1e-8,
  ravine: 2e-6,
  pockets: 2e-6,
  ripples: 1e-7,
};

const EXPECTED_METADATA = [
  {
    id: "bowl",
    name: "The Bowl",
    tagline: "A wide valley with one clear bottom.",
    formula: "f(x, y) = ½x² + 3y²",
    feature: "One minimum at (0, 0)",
    domain: { xMin: -3, xMax: 3, yMin: -2.25, yMax: 2.25 },
    start: { x: 2.2, y: 1.6 },
    defaultLearningRate: 0.04,
  },
  {
    id: "saddle",
    name: "The Saddle",
    tagline: "A pass between two valleys.",
    formula: "f(x, y) = x² − y² + ¼y⁴ + 1",
    feature: "Two minima at (0, ±√2), each with f = 0",
    domain: { xMin: -2.4, xMax: 2.4, yMin: -1.8, yMax: 1.8 },
    start: { x: 1.7, y: 0.2 },
    defaultLearningRate: 0.03,
  },
  {
    id: "ravine",
    name: "The Ravine",
    tagline: "A long, narrow valley that punishes haste.",
    formula: "f(x, y) = (1 − x)² + 100(y − x²)²",
    feature: "One valley, minimum at (1, 1)",
    domain: { xMin: -2, xMax: 2, yMin: -1, yMax: 2 },
    start: { x: -1.2, y: 1 },
    defaultLearningRate: 0.0015,
  },
  {
    id: "pockets",
    name: "The Pockets",
    tagline: "Four valleys, every one a temptation.",
    formula: "f(x, y) = (x² + y − 11)² + (x + y² − 7)²",
    feature: "Four minima, each with f = 0",
    domain: { xMin: -5, xMax: 5, yMin: -3.75, yMax: 3.75 },
    start: { x: 0, y: 0 },
    defaultLearningRate: 0.002,
  },
  {
    id: "ripples",
    name: "The Ripples",
    tagline: "False bottoms everywhere.",
    formula: "f(x, y) = ¼(x² + y²) + 2 − 2 cos(2x) cos(2y)",
    feature: "Many local dips; global minimum at (0, 0)",
    domain: { xMin: -3, xMax: 3, yMin: -2.25, yMax: 2.25 },
    start: { x: 2.4, y: 1.6 },
    defaultLearningRate: 0.01,
  },
] as const;

function centralDifferenceGradient(landscape: Landscape, x: number, y: number): Vec2 {
  const h = FINITE_DIFFERENCE_STEP;
  return {
    x: (landscape.value(x + h, y) - landscape.value(x - h, y)) / (2 * h),
    y: (landscape.value(x, y + h) - landscape.value(x, y - h)) / (2 * h),
  };
}

describe("LANDSCAPES", () => {
  it("is exported in the documented order", () => {
    expect(LANDSCAPES.map((landscape) => landscape.id)).toEqual(LANDSCAPE_ORDER);
  });

  it("has unique ids and can be looked up by id", () => {
    const ids = LANDSCAPES.map((landscape) => landscape.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const landscape of LANDSCAPES) {
      expect(getLandscape(landscape.id)).toBe(landscape);
    }
  });

  it("rejects unknown landscape ids at runtime", () => {
    expect(() => getLandscape("volcano" as LandscapeId)).toThrow(/Unknown landscape/);
  });

  it("keeps the field-guide copy and options exact", () => {
    for (const expected of EXPECTED_METADATA) {
      const landscape = getLandscape(expected.id);
      expect(landscape).toMatchObject(expected);
      expect(landscape.formula).toContain("f(x, y)");
    }
  });

  it("uses 4:3 domains that contain their starting points", () => {
    for (const landscape of LANDSCAPES) {
      const { xMin, xMax, yMin, yMax } = landscape.domain;
      expect(xMax - xMin).toBeGreaterThan(0);
      expect(yMax - yMin).toBeGreaterThan(0);
      expect((xMax - xMin) / (yMax - yMin)).toBeCloseTo(4 / 3, 10);

      expect(landscape.start.x).toBeGreaterThan(xMin);
      expect(landscape.start.x).toBeLessThan(xMax);
      expect(landscape.start.y).toBeGreaterThan(yMin);
      expect(landscape.start.y).toBeLessThan(yMax);
      expect(landscape.defaultLearningRate).toBeGreaterThan(0);
    }
  });

  it("hits its documented landmarks", () => {
    expect(getLandscape("bowl").value(0, 0)).toBeCloseTo(0, 12);
    expect(getLandscape("saddle").value(0, Math.SQRT2)).toBeCloseTo(0, 12);
    expect(getLandscape("ravine").value(1, 1)).toBeCloseTo(0, 12);
    expect(getLandscape("ripples").value(0, 0)).toBeCloseTo(0, 12);

    const pocketsMinima: readonly (readonly [number, number])[] = [
      [3, 2],
      [-2.805118, 3.131312],
      [-3.77931, -3.283186],
      [3.584428, -1.848126],
    ];
    for (const [x, y] of pocketsMinima) {
      expect(getLandscape("pockets").value(x, y)).toBeCloseTo(0, 6);
    }
  });

  for (const landscape of LANDSCAPES) {
    describe(`analytic gradient of ${landscape.id}`, () => {
      it("matches central finite differences across its domain", () => {
        const tolerance = GRADIENT_TOLERANCES[landscape.id];
        const { xMin, xMax, yMin, yMax } = landscape.domain;
        const probes = GRADIENT_PROBES[landscape.id];

        expect(probes.length).toBeGreaterThanOrEqual(5);
        for (const [x, y] of probes) {
          expect(x).toBeGreaterThanOrEqual(xMin);
          expect(x).toBeLessThanOrEqual(xMax);
          expect(y).toBeGreaterThanOrEqual(yMin);
          expect(y).toBeLessThanOrEqual(yMax);

          const analytic = landscape.gradient(x, y);
          const numeric = centralDifferenceGradient(landscape, x, y);
          expect(Number.isFinite(analytic.x)).toBe(true);
          expect(Number.isFinite(analytic.y)).toBe(true);
          expect(Math.abs(analytic.x - numeric.x)).toBeLessThanOrEqual(tolerance);
          expect(Math.abs(analytic.y - numeric.y)).toBeLessThanOrEqual(tolerance);
        }
      });
    });
  }
});
