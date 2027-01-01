import type { OptimizerDefinition } from "../core/types";

export type Glyph = OptimizerDefinition["glyph"];

const SHAPES: Record<Glyph, string> = {
  circle: '<circle cx="8" cy="8" r="4.5" fill="currentColor"/>',
  square: '<rect x="3.5" y="3.5" width="9" height="9" rx="1.3" fill="currentColor"/>',
  triangle:
    '<path d="M8 2.8 13.2 12.4H2.8Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>',
  diamond: '<path d="M8 2.4 13.6 8 8 13.6 2.4 8Z" fill="currentColor"/>',
  cross:
    '<path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  ring: '<circle cx="8" cy="8" r="4.4" fill="none" stroke="currentColor" stroke-width="2.4"/>',
};

/** Small inline marker for legends, buttons, and guide cards. */
export function glyphSvg(glyph: Glyph, color: string, size = 14, className = ""): string {
  const classes = className === "" ? "glyph" : `glyph ${className}`;
  return `<svg class="${classes}" width="${size}" height="${size}" viewBox="0 0 16 16" style="color:${color}" aria-hidden="true" focusable="false">${SHAPES[glyph]}</svg>`;
}

/** Draw just the glyph at a canvas point, sized in CSS pixels. */
export function drawGlyph(
  context: CanvasRenderingContext2D,
  glyph: Glyph,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  context.save();
  context.translate(cx, cy);
  context.fillStyle = color;
  context.strokeStyle = color;
  context.lineJoin = "round";
  context.lineCap = "round";

  switch (glyph) {
    case "circle": {
      context.beginPath();
      context.arc(0, 0, size, 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "square": {
      const half = size * 0.88;
      const corner = Math.max(1, size * 0.24);
      context.beginPath();
      context.roundRect(-half, -half, half * 2, half * 2, corner);
      context.fill();
      break;
    }
    case "triangle": {
      context.beginPath();
      context.moveTo(0, -size * 1.05);
      context.lineTo(size * 1.06, size * 0.86);
      context.lineTo(-size * 1.06, size * 0.86);
      context.closePath();
      context.fill();
      break;
    }
    case "diamond": {
      context.beginPath();
      context.moveTo(0, -size * 1.15);
      context.lineTo(size * 1.12, 0);
      context.lineTo(0, size * 1.15);
      context.lineTo(-size * 1.12, 0);
      context.closePath();
      context.fill();
      break;
    }
    case "cross": {
      context.lineWidth = Math.max(1.5, size * 0.5);
      const arm = size * 0.85;
      context.beginPath();
      context.moveTo(-arm, -arm);
      context.lineTo(arm, arm);
      context.moveTo(arm, -arm);
      context.lineTo(-arm, arm);
      context.stroke();
      break;
    }
    case "ring": {
      context.lineWidth = Math.max(1.6, size * 0.52);
      context.beginPath();
      context.arc(0, 0, size * 0.94, 0, Math.PI * 2);
      context.stroke();
      break;
    }
  }
  context.restore();
}

/**
 * A marker is a colored glyph on a little paper disc, so trails with similar
 * densities stay legible on every terrain palette.
 */
export function drawMarker(
  context: CanvasRenderingContext2D,
  glyph: Glyph,
  cx: number,
  cy: number,
  size: number,
  color: string,
  halo: string,
  emphasized = false,
): void {
  context.save();
  context.beginPath();
  context.arc(cx, cy, size * 1.72, 0, Math.PI * 2);
  context.fillStyle = halo;
  context.fill();
  if (emphasized) {
    context.lineWidth = 1.25;
    context.strokeStyle = color;
    context.stroke();
  }
  drawGlyph(context, glyph, cx, cy, size, color);
  context.restore();
}
