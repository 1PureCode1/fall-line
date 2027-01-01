import type { LandscapeId, OptimizerId } from "../core/types";
import type { TerrainPalette } from "../render/terrain";

/**
 * Each landscape gets its own paper tint, like a set of survey sheets from
 * slightly different field trips. Trails keep their own colors across all maps.
 */
export const TERRAIN_PALETTES: Record<LandscapeId, TerrainPalette> = {
  bowl: {
    paper: "#f5f1e5",
    elevation: ["#f5f0e3", "#e4e7d4", "#c9d7c1", "#a6bda9"],
    contour: "rgba(22, 53, 40, 0.18)",
    contourMajor: "rgba(22, 53, 40, 0.36)",
    shade: "rgba(23, 45, 35, 0.14)",
  },
  saddle: {
    paper: "#f6efdf",
    elevation: ["#f6eedc", "#ecdbb8", "#d9c091", "#bfa06f"],
    contour: "rgba(73, 52, 27, 0.19)",
    contourMajor: "rgba(73, 52, 27, 0.37)",
    shade: "rgba(84, 58, 31, 0.14)",
  },
  ravine: {
    paper: "#f6ecdf",
    elevation: ["#f6eadc", "#ead0b6", "#d4ac89", "#b3835c"],
    contour: "rgba(79, 44, 26, 0.19)",
    contourMajor: "rgba(79, 44, 26, 0.38)",
    shade: "rgba(91, 53, 33, 0.14)",
  },
  pockets: {
    paper: "#f0f2e9",
    elevation: ["#eff2e9", "#d6e3dc", "#b4cec7", "#8bafac"],
    contour: "rgba(18, 55, 53, 0.18)",
    contourMajor: "rgba(18, 55, 53, 0.36)",
    shade: "rgba(23, 55, 54, 0.13)",
  },
  ripples: {
    paper: "#f5eef0",
    elevation: ["#f5edf0", "#e6d5e0", "#cbb5cb", "#a991b1"],
    contour: "rgba(63, 39, 67, 0.18)",
    contourMajor: "rgba(63, 39, 67, 0.36)",
    shade: "rgba(59, 40, 62, 0.13)",
  },
};

export const TERRAIN_SHORT_NAMES: Record<LandscapeId, string> = {
  bowl: "Bowl",
  saddle: "Saddle",
  ravine: "Ravine",
  pockets: "Pockets",
  ripples: "Ripples",
};

/**
 * Line patterns mirror the marker glyphs. They keep trails distinguishable
 * when two optimizers are walking almost exactly on top of one another.
 */
export const OPTIMIZER_DASHES: Record<OptimizerId, readonly number[]> = {
  sgd: [],
  momentum: [9, 3, 2, 3],
  nesterov: [7, 4],
  adagrad: [1.5, 4],
  rmsprop: [5, 3],
  adam: [2, 2],
};

/**
 * Canvas can't read CSS custom properties, so the few tones it needs live here
 * too. These values mirror the tokens at the top of styles.css.
 */
export const UI_COLORS = {
  ink: "#16221b",
  inkSoft: "#34443a",
  muted: "#5c675e",
  paper: "#f1ede2",
  paperLight: "#faf7ef",
  accent: "#db4b2d",
  chartGrid: "rgba(22, 34, 27, 0.11)",
  chartDot: "#faf7ef",
} as const;

export const CHART_FONT =
  '10px "JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace';
