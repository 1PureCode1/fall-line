import { getLandscape } from "../core/landscapes";
import { getOptimizer } from "../core/optimizers";
import { advanceRun, createRun, isTerminal } from "../core/run";
import { createProjection, renderTerrain } from "../render/terrain";
import { TERRAIN_PALETTES, UI_COLORS } from "./palettes";

const HERO_WIDTH = 800;
const HERO_HEIGHT = 600;
const HERO_ROUTE_STEPS = 300;

/**
 * The decorative survey sheet in the hero. It is drawn with the same terrain
 * renderer and the same optimizer engine as the playground, so the little
 * illustration is an actual descent rather than a decorative squiggle.
 */
export function drawHeroArt(canvas: HTMLCanvasElement): void {
  const landscape = getLandscape("pockets");
  const palette = TERRAIN_PALETTES.pockets;
  const terrain = renderTerrain(landscape, {
    width: HERO_WIDTH,
    height: HERO_HEIGHT,
    pixelRatio: 1,
    palette,
  });

  canvas.width = HERO_WIDTH;
  canvas.height = HERO_HEIGHT;
  const context = canvas.getContext("2d");
  if (context === null) {
    return;
  }
  context.drawImage(terrain, 0, 0);

  const optimizer = getOptimizer("sgd");
  let run = createRun(optimizer, landscape, landscape.start);
  for (let step = 0; step < HERO_ROUTE_STEPS && !isTerminal(run); step += 1) {
    run = advanceRun(run, landscape, landscape.defaultLearningRate);
  }
  const projection = createProjection(landscape.domain, HERO_WIDTH, HERO_HEIGHT);

  const trace = (width: number, color: string, dash: number[]): void => {
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = color;
    context.lineWidth = width;
    context.setLineDash(dash);
    context.beginPath();
    run.points.forEach((point, index) => {
      const xy = projection.toCanvas(point.point);
      if (index === 0) {
        context.moveTo(xy.x, xy.y);
      } else {
        context.lineTo(xy.x, xy.y);
      }
    });
    context.stroke();
    context.restore();
  };

  trace(8, palette.paper, [0, 11]);
  trace(3.2, UI_COLORS.accent, [0, 11]);

  const endPoint = run.points[run.points.length - 1];
  if (endPoint !== undefined) {
    const end = projection.toCanvas(endPoint.point);
    context.save();
    context.beginPath();
    context.arc(end.x, end.y, 13, 0, Math.PI * 2);
    context.fillStyle = palette.paper;
    context.fill();
    context.lineWidth = 3.2;
    context.strokeStyle = UI_COLORS.accent;
    context.stroke();
    context.beginPath();
    context.arc(end.x, end.y, 4.6, 0, Math.PI * 2);
    context.fillStyle = UI_COLORS.accent;
    context.fill();
    context.restore();
  }
}
