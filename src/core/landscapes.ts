import type { Landscape, LandscapeId } from "./types";

/**
 * The five terrains, ordered from the most forgiving to the most deceptive.
 * Every gradient below is analytic and is pinned against central finite
 * differences in landscapes.test.ts.
 */
export const LANDSCAPES: readonly Landscape[] = [
  {
    id: "bowl",
    name: "The Bowl",
    tagline: "A wide valley with one clear bottom.",
    formula: "f(x, y) = ½x² + 3y²",
    feature: "One minimum at (0, 0)",
    domain: { xMin: -3, xMax: 3, yMin: -2.25, yMax: 2.25 },
    start: { x: 2.2, y: 1.6 },
    defaultLearningRate: 0.04,
    value(x, y) {
      return 0.5 * x * x + 3 * y * y;
    },
    gradient(x, y) {
      return { x, y: 6 * y };
    },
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
    value(x, y) {
      return x * x - y * y + 0.25 * y ** 4 + 1;
    },
    gradient(x, y) {
      return { x: 2 * x, y: -2 * y + y ** 3 };
    },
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
    value(x, y) {
      const residual = y - x * x;
      return (1 - x) ** 2 + 100 * residual * residual;
    },
    gradient(x, y) {
      const residual = y - x * x;
      return {
        x: -2 * (1 - x) - 400 * x * residual,
        y: 200 * residual,
      };
    },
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
    value(x, y) {
      const first = x * x + y - 11;
      const second = x + y * y - 7;
      return first * first + second * second;
    },
    gradient(x, y) {
      const first = x * x + y - 11;
      const second = x + y * y - 7;
      return {
        x: 4 * x * first + 2 * second,
        y: 2 * first + 4 * y * second,
      };
    },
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
    value(x, y) {
      return 0.25 * (x * x + y * y) + 2 - 2 * Math.cos(2 * x) * Math.cos(2 * y);
    },
    gradient(x, y) {
      return {
        x: 0.5 * x + 4 * Math.sin(2 * x) * Math.cos(2 * y),
        y: 0.5 * y + 4 * Math.cos(2 * x) * Math.sin(2 * y),
      };
    },
  },
];

export function getLandscape(id: LandscapeId): Landscape {
  const landscape = LANDSCAPES.find((candidate) => candidate.id === id);
  if (!landscape) {
    throw new Error(`Unknown landscape: ${id}`);
  }
  return landscape;
}
