import type { Run, RunPoint } from "../core/run";
import type { Landscape, Vec2 } from "../core/types";
import {
  createProjection,
  type Projection,
  renderTerrain,
  type TerrainPalette,
} from "../render/terrain";
import { drawMarker } from "./glyphs";
import { OPTIMIZER_DASHES } from "./palettes";

export interface MapScene {
  readonly runs: readonly Run[];
  readonly focused: string | null;
  readonly start: Vec2;
}

export interface MapViewOptions {
  readonly canvas: HTMLCanvasElement;
  readonly landscape: Landscape;
  readonly palette: TerrainPalette;
  readonly ink: string;
  readonly accent: string;
}

/**
 * Owns the visible map canvas: cached terrain raster, vector trails, markers
 * and the drop point. Terrain rasterisation is intentionally kept separate
 * from the fast 60fps overlay draw.
 */
export class MapView {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private landscape: Landscape;
  private palette: TerrainPalette;
  private readonly ink: string;
  private readonly accent: string;
  private scene: MapScene = {
    runs: [],
    focused: null,
    start: { x: 0, y: 0 },
  };
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;
  private terrain: HTMLCanvasElement | null = null;
  private projection: Projection | null = null;

  constructor(options: MapViewOptions) {
    this.canvas = options.canvas;
    const context = options.canvas.getContext("2d");
    if (context === null) {
      throw new Error("This browser does not support a 2D canvas.");
    }
    this.context = context;
    this.landscape = options.landscape;
    this.palette = options.palette;
    this.ink = options.ink;
    this.accent = options.accent;
  }

  getLandscape(): Landscape {
    return this.landscape;
  }

  setTerrain(landscape: Landscape, palette: TerrainPalette): void {
    this.landscape = landscape;
    this.palette = palette;
    this.terrain = null;
    this.resize();
  }

  setScene(scene: MapScene): void {
    this.scene = scene;
    this.draw();
  }

  /**
   * Match the backing store to the current CSS box and DPR. Calling this often
   * is cheap when nothing changed.
   */
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(0, rect.width);
    const height = Math.max(0, rect.height);
    const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
    if (width < 1 || height < 1) {
      return;
    }
    if (width === this.cssWidth && height === this.cssHeight && dpr === this.dpr) {
      return;
    }
    this.cssWidth = width;
    this.cssHeight = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.projection = createProjection(this.landscape.domain, width, height);
    this.terrain = null;
    this.draw();
  }

  /** Translate a pointer position into the mathematical domain, or null. */
  clientToDomain(clientX: number, clientY: number): Vec2 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      return null;
    }
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      return null;
    }
    return createProjection(this.landscape.domain, rect.width, rect.height).toDomain({
      x,
      y,
    });
  }

  draw(): void {
    const { context, cssWidth, cssHeight, dpr } = this;
    if (cssWidth < 1 || cssHeight < 1 || this.projection === null) {
      return;
    }
    if (this.terrain === null) {
      this.terrain = renderTerrain(this.landscape, {
        width: cssWidth,
        height: cssHeight,
        pixelRatio: dpr,
        palette: this.palette,
      });
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(this.terrain, 0, 0, cssWidth, cssHeight);

    const runs = this.scene.runs;
    const ordered = [...runs].sort((a, b) => {
      const aFocused = a.optimizer.id === this.scene.focused ? 1 : 0;
      const bFocused = b.optimizer.id === this.scene.focused ? 1 : 0;
      return aFocused - bFocused;
    });

    // Paper halos first, so crossings never erase a neighboring trail.
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = this.palette.paper;
    context.globalAlpha = 0.76;
    for (const run of ordered) {
      const focused = run.optimizer.id === this.scene.focused;
      this.traceRun(run, focused ? 5.9 : 4.7);
    }
    context.restore();

    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const run of ordered) {
      const focused = run.optimizer.id === this.scene.focused;
      context.strokeStyle = run.optimizer.color;
      context.globalAlpha = focused ? 1 : 0.9;
      context.lineWidth = focused ? 2.35 : 1.7;
      context.setLineDash([...(OPTIMIZER_DASHES[run.optimizer.id] ?? [])]);
      this.traceRun(run, null);
    }
    context.setLineDash([]);
    context.restore();

    // Current markers. A run that has not left the drop point does not need one.
    context.save();
    for (const run of ordered) {
      if (run.points.length < 2) {
        continue;
      }
      const latest = run.points[run.points.length - 1];
      if (latest === undefined) {
        continue;
      }
      const point = this.toCanvas(latest.point);
      if (point === null) {
        continue;
      }
      const focused = run.optimizer.id === this.scene.focused;
      drawMarker(
        context,
        run.optimizer.glyph,
        point.x,
        point.y,
        focused ? 4.8 : 4.15,
        run.optimizer.color,
        this.palette.paper,
        focused,
      );
    }
    context.restore();

    this.drawDropPoint();
  }

  private traceRun(run: Run, haloWidth: number | null): void {
    if (this.projection === null || run.points.length < 2) {
      return;
    }
    const { context } = this;
    context.beginPath();
    let penDown = false;
    for (const point of run.points) {
      const canvasPoint = this.runPointToCanvas(point);
      if (canvasPoint === null) {
        penDown = false;
        continue;
      }
      if (!penDown) {
        context.moveTo(canvasPoint.x, canvasPoint.y);
        penDown = true;
      } else {
        context.lineTo(canvasPoint.x, canvasPoint.y);
      }
    }
    if (penDown) {
      if (haloWidth !== null) {
        context.lineWidth = haloWidth;
      }
      context.stroke();
    }
  }

  /**
   * Keep coordinates near the paper when a diverged run flies far away; this
   * avoids building paths with astronomically large numbers. Points outside
   * the visible box can never be seen anyway.
   */
  private runPointToCanvas(point: RunPoint): Vec2 | null {
    if (this.projection === null) {
      return null;
    }
    const { domain } = this.landscape;
    const spanX = domain.xMax - domain.xMin;
    const spanY = domain.yMax - domain.yMin;
    const inside =
      Number.isFinite(point.point.x) &&
      Number.isFinite(point.point.y) &&
      point.point.x >= domain.xMin - spanX * 2 &&
      point.point.x <= domain.xMax + spanX * 2 &&
      point.point.y >= domain.yMin - spanY * 2 &&
      point.point.y <= domain.yMax + spanY * 2;
    if (!inside) {
      return null;
    }
    return this.projection.toCanvas(point.point);
  }

  private toCanvas(point: Vec2): Vec2 | null {
    if (this.projection === null) {
      return null;
    }
    const { domain } = this.landscape;
    if (
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < domain.xMin - 0.2 * (domain.xMax - domain.xMin) ||
      point.x > domain.xMax + 0.2 * (domain.xMax - domain.xMin) ||
      point.y < domain.yMin - 0.2 * (domain.yMax - domain.yMin) ||
      point.y > domain.yMax + 0.2 * (domain.yMax - domain.yMin)
    ) {
      return null;
    }
    return this.projection.toCanvas(point);
  }

  private drawDropPoint(): void {
    if (this.projection === null) {
      return;
    }
    const { context } = this;
    const center = this.projection.toCanvas(this.scene.start);
    context.save();
    context.globalAlpha = 0.96;
    context.beginPath();
    context.arc(center.x, center.y, 7.2, 0, Math.PI * 2);
    context.fillStyle = this.palette.paper;
    context.fill();
    context.lineWidth = 1.2;
    context.strokeStyle = this.ink;
    context.stroke();

    // Four survey ticks around the drop ring.
    context.globalAlpha = 0.42;
    context.lineWidth = 1;
    for (let i = 0; i < 4; i += 1) {
      const angle = (Math.PI / 2) * i;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      context.beginPath();
      context.moveTo(center.x + cos * 9.1, center.y + sin * 9.1);
      context.lineTo(center.x + cos * 11.7, center.y + sin * 11.7);
      context.stroke();
    }

    context.globalAlpha = 1;
    context.beginPath();
    context.arc(center.x, center.y, 2.35, 0, Math.PI * 2);
    context.fillStyle = this.accent;
    context.fill();
    context.restore();
  }
}
