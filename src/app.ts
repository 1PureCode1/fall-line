import {
  learningRateToSlider,
  type PlaygroundConfig,
  parseConfig,
  sliderToLearningRate,
  toQueryString,
} from "./core/config";
import { type Experiment, getExperiment } from "./core/experiments";
import { formatAlpha, formatCoordinate, formatLoss, formatStep } from "./core/format";
import { getLandscape, LANDSCAPES } from "./core/landscapes";
import { SLIDER_MAX, STEPS_PER_SECOND } from "./core/limits";
import { describeRun } from "./core/notes";
import { getOptimizer, OPTIMIZERS } from "./core/optimizers";
import { advanceRuns, createRun, type Run } from "./core/run";
import type { Landscape, LandscapeId, OptimizerId, Vec2 } from "./core/types";
import { byId, el, iconHost } from "./ui/dom";
import { populateFieldGuide } from "./ui/field-guide";
import { glyphSvg } from "./ui/glyphs";
import { type IconName, icon } from "./ui/icons";
import { drawLossChart } from "./ui/loss-chart";
import { MapView } from "./ui/map-view";
import { TERRAIN_PALETTES, TERRAIN_SHORT_NAMES, UI_COLORS } from "./ui/palettes";
import {
  activeRuns,
  allTerminal,
  currentStep,
  RUN_STATUS_LABEL,
  runStateSummary,
} from "./ui/state";

interface AppState {
  config: PlaygroundConfig;
  runs: Run[];
  playing: boolean;
}

interface ReadoutRefs {
  readonly button: HTMLButtonElement;
  readonly status: HTMLSpanElement;
  readonly loss: HTMLSpanElement;
}

const SHORT_LABEL: Record<OptimizerId, string> = {
  sgd: "SGD",
  momentum: "Momentum",
  nesterov: "Nesterov",
  adagrad: "AdaGrad",
  rmsprop: "RMSProp",
  adam: "Adam",
};

/** Use a typographic minus in human-facing readouts. */
function asDisplay(text: string): string {
  return text.replace(/-/g, "−");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isOptimizerId(value: string | undefined): value is OptimizerId {
  return OPTIMIZERS.some((optimizer) => optimizer.id === value);
}

export function startApp(): void {
  const dom = {
    playground: byId<HTMLElement>("playground"),
    terrainOptions: byId<HTMLDivElement>("terrain-options"),
    lrSlider: byId<HTMLInputElement>("lr-slider"),
    lrOutput: byId<HTMLOutputElement>("lr-output"),
    runButton: byId<HTMLButtonElement>("run-button"),
    stepButton: byId<HTMLButtonElement>("step-button"),
    rewindButton: byId<HTMLButtonElement>("rewind-button"),
    shareButton: byId<HTMLButtonElement>("share-button"),
    randomStart: byId<HTMLButtonElement>("random-start"),
    defaultStart: byId<HTMLButtonElement>("default-start"),
    terrainIndex: byId<HTMLElement>("terrain-index"),
    terrainName: byId<HTMLHeadingElement>("terrain-name"),
    terrainTagline: byId<HTMLElement>("terrain-tagline"),
    terrainFormula: byId<HTMLElement>("terrain-formula"),
    dropCoords: byId<HTMLElement>("drop-coords"),
    mapCanvas: byId<HTMLCanvasElement>("map-canvas"),
    mapStage: byId<HTMLDivElement>("map-stage"),
    mapHover: byId<HTMLDivElement>("map-hover"),
    legend: byId<HTMLDivElement>("legend"),
    leaderboard: byId<HTMLOListElement>("leaderboard"),
    stepCount: byId<HTMLElement>("step-count"),
    runState: byId<HTMLElement>("run-state"),
    runSummary: byId<HTMLElement>("run-summary"),
    noteWalker: byId<HTMLElement>("note-walker"),
    noteText: byId<HTMLElement>("note-text"),
    noteRule: byId<HTMLElement>("note-rule"),
    lossChart: byId<HTMLCanvasElement>("loss-chart"),
    liveRegion: byId<HTMLDivElement>("live-region"),
    terrainGuide: byId<HTMLElement>("terrain-guide"),
    optimizerGuide: byId<HTMLElement>("optimizer-guide"),
    experimentList: byId<HTMLOListElement>("experiment-list"),
  };

  const terrainInputs = new Map<LandscapeId, HTMLInputElement>();
  const readoutRefs = new Map<OptimizerId, ReadoutRefs>();

  let shareFeedback = false;
  let shareFeedbackTimer: number | null = null;
  let announceTimer: number | null = null;
  let rafId: number | null = null;
  let lastFrameTime = 0;
  let accumulator = 0;
  let lastUiPaint = 0;
  let lastNotePaint = 0;
  let resizeScheduled = false;
  let pendingAutoRun = false;
  let firstLookActive = false;

  const initialConfig = parseConfig(window.location.search);
  const initialSnapshot = new URLSearchParams(window.location.search).has("steps");
  const reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  pendingAutoRun = !initialSnapshot && !reducedMotion;

  const state: AppState = {
    config: { ...initialConfig, steps: 0 },
    runs: [],
    playing: false,
  };

  function currentLandscape(): Landscape {
    return getLandscape(state.config.terrain);
  }

  function makeRuns(): Run[] {
    const landscape = currentLandscape();
    return OPTIMIZERS.map((optimizer) => createRun(optimizer, landscape, state.config.start));
  }

  function visibleRuns(): Run[] {
    return state.runs.filter((run) => state.config.visible.includes(run.optimizer.id));
  }

  state.runs = makeRuns();
  if (initialSnapshot) {
    const landscape = currentLandscape();
    for (let step = 0; step < initialConfig.steps; step += 1) {
      if (allTerminal(visibleRuns())) {
        break;
      }
      state.runs = advanceRuns(state.runs, landscape, state.config.learningRate);
    }
  }

  const mapView = new MapView({
    canvas: dom.mapCanvas,
    landscape: currentLandscape(),
    palette: TERRAIN_PALETTES[state.config.terrain],
    ink: UI_COLORS.ink,
    accent: UI_COLORS.accent,
  });

  // -----------------------------------------------------------------------
  // Small doors into the DOM
  // -----------------------------------------------------------------------

  function announce(message: string): void {
    dom.liveRegion.textContent = "";
    if (announceTimer !== null) {
      window.clearTimeout(announceTimer);
    }
    announceTimer = window.setTimeout(() => {
      announceTimer = null;
      dom.liveRegion.textContent = message;
    }, 30);
  }

  function setButtonContent(button: HTMLButtonElement, iconName: IconName, label: string): void {
    button.replaceChildren(
      iconHost("button-icon", icon(iconName)),
      el("span", "button-label", label),
    );
  }

  function buildTerrainOptions(): void {
    const fragment = document.createDocumentFragment();
    LANDSCAPES.forEach((landscape, index) => {
      const tab = el("label", "terrain-tab");
      tab.title = landscape.tagline;

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "terrain";
      input.value = landscape.id;
      input.checked = landscape.id === state.config.terrain;
      input.setAttribute("aria-label", landscape.name);
      input.addEventListener("change", () => {
        if (input.checked) {
          applyTerrain(landscape.id);
        }
      });
      terrainInputs.set(landscape.id, input);

      tab.append(
        input,
        el("span", "terrain-number", String(index + 1).padStart(2, "0")),
        el("span", "terrain-label", TERRAIN_SHORT_NAMES[landscape.id]),
      );
      fragment.append(tab);
    });
    dom.terrainOptions.replaceChildren(fragment);
  }

  function paintTerrainTabs(): void {
    for (const [id, input] of terrainInputs) {
      input.checked = id === state.config.terrain;
    }
  }

  // -----------------------------------------------------------------------
  // Painting
  // -----------------------------------------------------------------------

  function rebuildLegend(): void {
    const fragment = document.createDocumentFragment();
    for (const optimizer of OPTIMIZERS) {
      const visible = state.config.visible.includes(optimizer.id);
      const focused = state.config.focused === optimizer.id;
      const button = el("button", "legend-chip");
      button.type = "button";
      button.dataset.optimizer = optimizer.id;
      button.style.setProperty("--walker-color", optimizer.color);
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute("aria-label", optimizer.name);
      button.title = visible
        ? `Hide ${optimizer.name} from the map`
        : `Show ${optimizer.name} on the map`;
      button.classList.toggle("is-hidden", !visible);
      button.classList.toggle("is-focused", focused && visible);
      button.append(
        iconHost("legend-glyph", glyphSvg(optimizer.glyph, optimizer.color, 14)),
        el("span", "legend-label", SHORT_LABEL[optimizer.id]),
      );
      fragment.append(button);
    }
    dom.legend.replaceChildren(fragment);
  }

  function rebuildReadouts(): void {
    const fragment = document.createDocumentFragment();
    readoutRefs.clear();
    for (const optimizer of OPTIMIZERS) {
      if (!state.config.visible.includes(optimizer.id)) {
        continue;
      }
      const item = el("li", "readout-item");
      const button = el("button", "readout-row");
      button.type = "button";
      button.dataset.optimizer = optimizer.id;
      button.style.setProperty("--walker-color", optimizer.color);

      const main = el("span", "readout-main");
      const name = el("span", "readout-name", optimizer.name);
      const status = el("span", "readout-status", "ready");
      main.append(name, status);
      const loss = el("span", "readout-loss", "—");

      button.append(
        iconHost("readout-glyph", glyphSvg(optimizer.glyph, optimizer.color, 13)),
        main,
        loss,
        el("span", "sr-only", "Show field note"),
      );
      item.append(button);
      fragment.append(item);
      readoutRefs.set(optimizer.id, { button, status, loss });
    }
    dom.leaderboard.replaceChildren(fragment);
    paintReadouts();
  }

  function paintReadouts(): void {
    const runsById = new Map<OptimizerId, Run>();
    for (const run of state.runs) {
      runsById.set(run.optimizer.id, run);
    }
    for (const optimizer of OPTIMIZERS) {
      const refs = readoutRefs.get(optimizer.id);
      const run = runsById.get(optimizer.id);
      if (refs === undefined || run === undefined) {
        continue;
      }
      const latest = run.points[run.points.length - 1];
      const lossText = latest === undefined ? "—" : asDisplay(formatLoss(latest.loss));
      const statusText = RUN_STATUS_LABEL[run.status];
      const focused = state.config.focused === optimizer.id;
      refs.loss.textContent = lossText;
      refs.status.textContent = statusText;
      refs.button.classList.toggle("is-focused", focused);
      refs.button.setAttribute("aria-pressed", String(focused));
      refs.button.title = focused ? "Showing in the field note" : "Show in the field note";
    }
  }

  function paintRateOutput(): void {
    const rate = state.config.learningRate;
    const text = formatAlpha(rate);
    dom.lrOutput.textContent = text;
    const position = Number(dom.lrSlider.value);
    dom.lrSlider.style.setProperty("--lr-progress", `${(position / SLIDER_MAX) * 100}%`);
    dom.lrSlider.setAttribute("aria-valuetext", `Step size α = ${text}`);
  }

  function paintSlider(): void {
    dom.lrSlider.value = String(learningRateToSlider(state.config.learningRate));
    paintRateOutput();
  }

  function paintMapHeader(): void {
    const landscape = currentLandscape();
    const index = LANDSCAPES.findIndex((candidate) => candidate.id === landscape.id);
    dom.terrainIndex.textContent = `Terrain ${String(index + 1).padStart(2, "0")}`;
    dom.terrainName.textContent = landscape.name;
    dom.terrainTagline.textContent = landscape.tagline;
    dom.terrainFormula.textContent = landscape.formula;
    dom.dropCoords.textContent = `x ${asDisplay(formatCoordinate(state.config.start.x))} · y ${asDisplay(formatCoordinate(state.config.start.y))}`;

    const visibleNames = state.config.visible.map((id) => getOptimizer(id).name).join(", ");
    dom.mapCanvas.setAttribute(
      "aria-label",
      `Loss surface of ${landscape.name}. Drop point at x ${formatCoordinate(
        state.config.start.x,
      )}, y ${formatCoordinate(state.config.start.y)}. Visible optimizers: ${visibleNames}.`,
    );
  }

  function paintMap(): void {
    mapView.setScene({
      runs: visibleRuns(),
      focused: state.config.focused,
      start: state.config.start,
    });
  }

  function paintStepAndState(): void {
    const runs = visibleRuns();
    const step = currentStep(runs);
    dom.stepCount.textContent = formatStep(step);
    const summary = runStateSummary(runs, state.playing);
    dom.runState.textContent = summary.label;
    dom.runState.dataset.state = summary.kind;
  }

  function paintRunSummary(): void {
    const runs = visibleRuns();
    const step = currentStep(runs);
    if (runs.length === 0 || step === 0) {
      dom.runSummary.hidden = true;
      dom.runSummary.textContent = "";
      return;
    }
    if (allTerminal(runs)) {
      const settled = runs.filter((run) => run.status === "settled").length;
      const offMap = runs.filter((run) => run.status === "off-map").length;
      const horizon = runs.filter((run) => run.status === "horizon").length;
      const pieces: string[] = [];
      if (settled > 0) {
        pieces.push(`${settled} settled`);
      }
      if (offMap > 0) {
        pieces.push(`${offMap} off map`);
      }
      if (horizon > 0) {
        pieces.push(`${horizon} at horizon`);
      }
      dom.runSummary.textContent = pieces.join(" · ");
      dom.runSummary.hidden = pieces.length === 0;
      return;
    }
    const active = activeRuns(runs);
    if (active.length === 1 && runs.length > 1) {
      const walker = active[0];
      if (walker !== undefined) {
        dom.runSummary.textContent = `${runs.length - 1} finished · ${SHORT_LABEL[walker.optimizer.id]} still moving`;
        dom.runSummary.hidden = false;
        return;
      }
    }
    dom.runSummary.hidden = true;
    dom.runSummary.textContent = "";
  }

  function paintPlayback(): void {
    const runs = visibleRuns();
    const step = currentStep(runs);
    const finished = allTerminal(runs);
    let iconName: IconName = "play";
    let label = "Run";
    let title = "Release the walkers from the drop point";

    if (state.playing) {
      iconName = "pause";
      label = "Pause";
      title = `Pause the descent at step ${step}`;
    } else if (finished) {
      label = "Run again";
      title = "Reset every walker and run again from the same drop point";
    } else if (step > 0) {
      label = "Continue";
      title = `Continue the descent from step ${step}`;
    }

    setButtonContent(dom.runButton, iconName, label);
    dom.runButton.title = title;
    dom.runButton.classList.toggle("is-running", state.playing);

    dom.stepButton.disabled = state.playing || finished;
    dom.stepButton.title = state.playing
      ? "Pause before stepping by hand"
      : finished
        ? "Every walker has stopped"
        : "Advance every walker by one step";
    dom.rewindButton.title = "Return every walker to the drop point";
  }

  function paintShareButton(): void {
    setButtonContent(
      dom.shareButton,
      shareFeedback ? "check" : "link",
      shareFeedback ? "Copied" : "Copy link",
    );
    dom.shareButton.title = shareFeedback
      ? "Link copied to the clipboard"
      : "Copy a link to this exact step";
    dom.shareButton.classList.toggle("is-copied", shareFeedback);
  }

  function paintNote(): void {
    const run = state.runs.find((candidate) => candidate.optimizer.id === state.config.focused);
    if (run === undefined) {
      return;
    }
    dom.noteWalker.replaceChildren(
      iconHost("note-glyph", glyphSvg(run.optimizer.glyph, run.optimizer.color, 13)),
      el("span", "note-walker-name", run.optimizer.name),
    );
    dom.noteText.textContent = describeRun(run, currentLandscape());
    dom.noteRule.textContent = run.optimizer.rule;
    lastNotePaint = performance.now();
  }

  function paintChart(): void {
    const runs = visibleRuns();
    drawLossChart(dom.lossChart, runs, state.config.focused);

    let best: Run | null = null;
    let bestLoss = Number.POSITIVE_INFINITY;
    for (const run of runs) {
      const latest = run.points[run.points.length - 1];
      if (latest !== undefined && latest.loss < bestLoss) {
        best = run;
        bestLoss = latest.loss;
      }
    }
    const breakdown = runs
      .map((run) => {
        const latest = run.points[run.points.length - 1];
        const loss = latest === undefined ? "—" : formatLoss(latest.loss);
        return `${run.optimizer.name}: ${RUN_STATUS_LABEL[run.status]}, loss ${loss}`;
      })
      .join(". ");
    dom.lossChart.setAttribute(
      "aria-label",
      breakdown === ""
        ? "Loss curves for the visible optimizers"
        : `Loss curves on a log scale. ${breakdown}.${
            best === null ? "" : ` The lowest current loss is ${formatLoss(bestLoss)}.`
          }`,
    );
  }

  /**
   * Repaint the live part of the sheet. `forceNote` is used for pauses and
   * discrete actions; during continuous animation the field note is throttled
   * so it doesn't flicker between plausible explanations.
   */
  function paintLiveDom(forceNote: boolean): void {
    paintStepAndState();
    paintRunSummary();
    paintReadouts();
    const now = performance.now();
    if (forceNote || now - lastNotePaint > 500) {
      paintNote();
    }
    paintChart();
  }

  // -----------------------------------------------------------------------
  // URL state and sharing
  // -----------------------------------------------------------------------

  function replaceUrl(url: URL): void {
    try {
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // History can be unavailable on exotic origins; the app still works.
    }
  }

  function syncUrl(): void {
    const url = new URL(window.location.href);
    url.search = toQueryString({ ...state.config, steps: 0 });
    replaceUrl(url);
  }

  function clearSnapshotParam(): void {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("steps")) {
      return;
    }
    url.searchParams.delete("steps");
    replaceUrl(url);
  }

  function shareLink(): string {
    const url = new URL(window.location.href);
    url.search = toQueryString(
      { ...state.config, steps: currentStep(visibleRuns()) },
      { includeSteps: true },
    );
    url.hash = "playground";
    return url.toString();
  }

  async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to the legacy selection-based copy below.
      }
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }

  // -----------------------------------------------------------------------
  // State transitions
  // -----------------------------------------------------------------------

  function resetRuns(): void {
    state.runs = makeRuns();
    pendingAutoRun = false;
    firstLookActive = false;
  }

  function advanceSteps(count: number): void {
    const landscape = currentLandscape();
    for (let i = 0; i < count; i += 1) {
      if (allTerminal(visibleRuns())) {
        break;
      }
      state.runs = advanceRuns(state.runs, landscape, state.config.learningRate);
    }
  }

  function applyTerrain(nextTerrain: LandscapeId): void {
    if (nextTerrain === state.config.terrain) {
      return;
    }
    const wasPlaying = state.playing;
    const landscape = getLandscape(nextTerrain);
    state.config = {
      ...state.config,
      terrain: nextTerrain,
      learningRate: landscape.defaultLearningRate,
      start: { ...landscape.start },
      steps: 0,
    };
    mapView.setTerrain(landscape, TERRAIN_PALETTES[nextTerrain]);
    resetRuns();
    hideHover();
    paintTerrainTabs();
    paintSlider();
    paintMapHeader();
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    syncUrl();
    if (wasPlaying) {
      startAnimation();
    }
    announce(`${landscape.name} selected.`);
  }

  function applyStart(nextStart: Vec2): void {
    const wasPlaying = state.playing;
    const landscape = currentLandscape();
    const start = {
      x: clamp(nextStart.x, landscape.domain.xMin, landscape.domain.xMax),
      y: clamp(nextStart.y, landscape.domain.yMin, landscape.domain.yMax),
    };
    state.config = { ...state.config, start, steps: 0 };
    resetRuns();
    paintMapHeader();
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    syncUrl();
    if (wasPlaying) {
      startAnimation();
    }
    announce(
      `Drop point at x ${asDisplay(formatCoordinate(start.x))}, y ${asDisplay(
        formatCoordinate(start.y),
      )}.`,
    );
  }

  function applyLearningRate(nextRate: number): void {
    const wasPlaying = state.playing;
    state.config = { ...state.config, learningRate: nextRate, steps: 0 };
    resetRuns();
    paintRateOutput();
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    if (wasPlaying) {
      startAnimation();
    }
  }

  function toggleOptimizer(id: OptimizerId): void {
    const visible = state.config.visible;
    const wasVisible = visible.includes(id);
    if (wasVisible && visible.length === 1) {
      announce("At least one walker must stay on the map.");
      return;
    }

    const nextSet = new Set<OptimizerId>(visible);
    if (wasVisible) {
      nextSet.delete(id);
    } else {
      nextSet.add(id);
    }
    const nextVisible = OPTIMIZERS.map((optimizer) => optimizer.id).filter((id) => nextSet.has(id));
    let focused = state.config.focused;
    if (!nextVisible.includes(focused)) {
      focused = nextVisible[0] ?? "sgd";
    }

    const wasPlaying = state.playing;
    const restoreLegendFocus = dom.legend.contains(document.activeElement);
    pendingAutoRun = false;
    firstLookActive = false;
    state.config = { ...state.config, visible: nextVisible, focused };
    rebuildLegend();
    if (restoreLegendFocus) {
      dom.legend.querySelector<HTMLButtonElement>(`button[data-optimizer="${id}"]`)?.focus();
    }
    rebuildReadouts();
    paintMapHeader();
    paintMap();
    const runs = visibleRuns();
    if (wasPlaying && allTerminal(runs)) {
      state.playing = false;
      stopAnimation();
    }
    paintLiveDom(true);
    paintPlayback();
    syncUrl();
    if (wasPlaying && !allTerminal(runs)) {
      startAnimation();
    }
    announce(
      `${getOptimizer(id).name} ${wasVisible ? "hidden" : "shown"} at step ${currentStep(runs)}.`,
    );
  }

  function setFocus(id: OptimizerId): void {
    if (!state.config.visible.includes(id) || state.config.focused === id) {
      return;
    }
    pendingAutoRun = false;
    firstLookActive = false;
    state.config = { ...state.config, focused: id };
    rebuildLegend();
    paintReadouts();
    paintMap();
    paintNote();
    paintChart();
    syncUrl();
    announce(`Field note: ${getOptimizer(id).name}.`);
  }

  function applyExperiment(experiment: Experiment): void {
    const landscape = getLandscape(experiment.terrain);
    const requested = new Set<OptimizerId>(experiment.visible);
    const visible = OPTIMIZERS.map((optimizer) => optimizer.id).filter((id) => requested.has(id));
    const focused = visible.includes(experiment.focused)
      ? experiment.focused
      : (visible[0] ?? "sgd");

    stopAnimation();
    state.playing = false;
    state.config = {
      ...state.config,
      terrain: experiment.terrain,
      learningRate: landscape.defaultLearningRate * (experiment.learningRateScale ?? 1),
      start: { ...landscape.start },
      visible,
      focused,
      steps: 0,
    };
    mapView.setTerrain(landscape, TERRAIN_PALETTES[experiment.terrain]);
    resetRuns();
    hideHover();
    paintTerrainTabs();
    paintSlider();
    paintMapHeader();
    rebuildLegend();
    rebuildReadouts();
    state.playing = true;
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    syncUrl();
    startAnimation();
    dom.mapCanvas.focus({ preventScroll: true });
    dom.mapCanvas.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    announce(`Experiment loaded: ${experiment.title} Running.`);
  }

  function startAnimation(): void {
    if (rafId !== null) {
      return;
    }
    state.playing = true;
    lastFrameTime = performance.now();
    accumulator = 0;
    rafId = window.requestAnimationFrame(animationFrame);
  }

  function startInitialRun(): void {
    if (!pendingAutoRun || state.playing) {
      return;
    }
    pendingAutoRun = false;
    const runs = visibleRuns();
    if (allTerminal(runs)) {
      return;
    }
    firstLookActive = runs.length >= 4;
    state.playing = true;
    paintStepAndState();
    paintPlayback();
    startAnimation();
  }

  function stopAnimation(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function announceRunFinished(): void {
    const runs = visibleRuns();
    const step = currentStep(runs);
    const settled = runs.filter((run) => run.status === "settled").length;
    const offMap = runs.filter((run) => run.status === "off-map").length;
    const horizon = runs.filter((run) => run.status === "horizon").length;
    const pieces = [`${settled} of ${runs.length} settled`];
    if (offMap > 0) {
      pieces.push(`${offMap} left the map`);
    }
    if (horizon > 0) {
      pieces.push(`${horizon} reached the horizon`);
    }
    announce(`Finished at step ${step}: ${pieces.join(", ")}.`);
  }

  function animationFrame(now: number): void {
    rafId = null;
    if (!state.playing) {
      return;
    }
    const beforeActive = activeRuns(visibleRuns()).length;
    const elapsed = Math.min(0.12, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    accumulator += elapsed * STEPS_PER_SECOND;
    let wanted = Math.floor(accumulator);
    accumulator -= wanted;
    if (wanted > 8) {
      wanted = 8;
      accumulator = 0;
    }
    if (wanted > 0) {
      advanceSteps(wanted);
      paintMap();
      if (now - lastUiPaint > 70) {
        paintLiveDom(false);
        lastUiPaint = now;
      }
    }
    const activeNow = activeRuns(visibleRuns());
    if (firstLookActive && beforeActive > 1 && activeNow.length === 1) {
      const lone = activeNow[0];
      if (lone !== undefined) {
        state.playing = false;
        stopAnimation();
        firstLookActive = false;
        if (state.config.focused !== lone.optimizer.id) {
          state.config = { ...state.config, focused: lone.optimizer.id };
          rebuildLegend();
          paintReadouts();
          syncUrl();
        }
        paintMap();
        paintLiveDom(true);
        paintPlayback();
        announce(
          `${lone.optimizer.name} is the only walker still moving. Paused at step ${currentStep(
            visibleRuns(),
          )} — press Continue to keep watching.`,
        );
        return;
      }
    }
    if (allTerminal(visibleRuns())) {
      state.playing = false;
      firstLookActive = false;
      stopAnimation();
      paintLiveDom(true);
      paintPlayback();
      announceRunFinished();
      return;
    }
    if (state.playing) {
      rafId = window.requestAnimationFrame(animationFrame);
    }
  }

  // -----------------------------------------------------------------------
  // Interaction handlers
  // -----------------------------------------------------------------------

  function handleRunButton(): void {
    pendingAutoRun = false;
    firstLookActive = false;
    if (state.playing) {
      state.playing = false;
      stopAnimation();
      clearSnapshotParam();
      paintLiveDom(true);
      paintPlayback();
      announce(`Paused at step ${currentStep(visibleRuns())}.`);
      return;
    }
    if (allTerminal(visibleRuns())) {
      resetRuns();
    }
    clearSnapshotParam();
    state.playing = true;
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    startAnimation();
    announce("Descending.");
  }

  function handleStep(): void {
    if (state.playing || allTerminal(visibleRuns())) {
      return;
    }
    const stepHadFocus = document.activeElement === dom.stepButton;
    pendingAutoRun = false;
    firstLookActive = false;
    advanceSteps(1);
    clearSnapshotParam();
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    if (stepHadFocus && dom.stepButton.disabled) {
      dom.runButton.focus();
    }
    if (allTerminal(visibleRuns())) {
      announceRunFinished();
    } else {
      announce(`Step ${formatStep(currentStep(visibleRuns()))}.`);
    }
  }

  function handleRewind(): void {
    state.playing = false;
    stopAnimation();
    resetRuns();
    clearSnapshotParam();
    paintMap();
    paintLiveDom(true);
    paintPlayback();
    announce("Walkers returned to the drop point.");
  }

  async function handleShare(): Promise<void> {
    const link = shareLink();
    const copied = await copyText(link);
    if (!copied) {
      announce("Could not copy the link automatically.");
      window.prompt("Copy this link", link);
      return;
    }
    shareFeedback = true;
    paintShareButton();
    if (shareFeedbackTimer !== null) {
      window.clearTimeout(shareFeedbackTimer);
    }
    shareFeedbackTimer = window.setTimeout(() => {
      shareFeedback = false;
      shareFeedbackTimer = null;
      paintShareButton();
    }, 1800);
    announce(`Link to step ${currentStep(visibleRuns())} copied.`);
  }

  function hideHover(): void {
    dom.mapHover.classList.remove("is-visible");
  }

  function showHover(point: Vec2, clientX: number, clientY: number): void {
    const landscape = currentLandscape();
    const loss = landscape.value(point.x, point.y);
    dom.mapHover.textContent = `x ${asDisplay(formatCoordinate(point.x))} · y ${asDisplay(
      formatCoordinate(point.y),
    )} · f ${asDisplay(formatLoss(loss))}`;
    dom.mapHover.classList.add("is-visible");

    const stageRect = dom.mapStage.getBoundingClientRect();
    const pointerX = clientX - stageRect.left;
    const pointerY = clientY - stageRect.top;
    const hoverWidth = dom.mapHover.offsetWidth;
    const hoverHeight = dom.mapHover.offsetHeight;
    let left = pointerX + 14;
    let top = pointerY - hoverHeight - 12;
    if (left + hoverWidth > stageRect.width - 8) {
      left = pointerX - hoverWidth - 14;
    }
    if (top < 8) {
      top = pointerY + 20;
    }
    dom.mapHover.style.left = `${Math.round(Math.max(8, left))}px`;
    dom.mapHover.style.top = `${Math.round(Math.max(8, top))}px`;
  }

  function handleMapClick(event: MouseEvent): void {
    const point = mapView.clientToDomain(event.clientX, event.clientY);
    if (point !== null) {
      applyStart(point);
    }
  }

  function handleMapPointerMove(event: PointerEvent): void {
    if (event.pointerType === "touch") {
      return;
    }
    const point = mapView.clientToDomain(event.clientX, event.clientY);
    if (point === null) {
      hideHover();
      return;
    }
    showHover(point, event.clientX, event.clientY);
  }

  function handleMapKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const landscape = currentLandscape();
    const { xMin, xMax, yMin, yMax } = landscape.domain;
    const fraction = event.shiftKey ? 0.005 : 0.02;
    let next: Vec2 = { ...state.config.start };
    switch (event.key) {
      case "ArrowLeft":
        next = { ...next, x: next.x - (xMax - xMin) * fraction };
        break;
      case "ArrowRight":
        next = { ...next, x: next.x + (xMax - xMin) * fraction };
        break;
      case "ArrowUp":
        next = { ...next, y: next.y + (yMax - yMin) * fraction };
        break;
      case "ArrowDown":
        next = { ...next, y: next.y - (yMax - yMin) * fraction };
        break;
      case "Home":
        next = { ...landscape.start };
        break;
      default:
        return;
    }
    event.preventDefault();
    applyStart(next);
  }

  function handleLegendClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>("button[data-optimizer]");
    if (button === null || button.parentElement !== dom.legend) {
      return;
    }
    if (isOptimizerId(button.dataset.optimizer)) {
      toggleOptimizer(button.dataset.optimizer);
    }
  }

  function handleReadoutClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>("button[data-optimizer]");
    if (button === null) {
      return;
    }
    if (isOptimizerId(button.dataset.optimizer)) {
      setFocus(button.dataset.optimizer);
    }
  }

  function handleExperimentClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>("button[data-experiment]");
    if (button === null) {
      return;
    }
    const experiment = getExperiment(button.dataset.experiment);
    if (experiment !== undefined) {
      applyExperiment(experiment);
    }
  }

  function scheduleResize(): void {
    if (resizeScheduled) {
      return;
    }
    resizeScheduled = true;
    window.requestAnimationFrame(() => {
      resizeScheduled = false;
      mapView.resize();
      paintChart();
    });
  }

  // -----------------------------------------------------------------------
  // Wiring and first paint
  // -----------------------------------------------------------------------

  buildTerrainOptions();
  populateFieldGuide(dom.terrainGuide, dom.optimizerGuide, dom.experimentList);
  setButtonContent(dom.stepButton, "step", "Step");
  setButtonContent(dom.rewindButton, "rewind", "Reset");
  paintShareButton();

  dom.runButton.addEventListener("click", handleRunButton);
  dom.stepButton.addEventListener("click", handleStep);
  dom.rewindButton.addEventListener("click", handleRewind);
  dom.shareButton.addEventListener("click", () => {
    void handleShare();
  });
  dom.randomStart.addEventListener("click", () => {
    const domain = currentLandscape().domain;
    const marginX = (domain.xMax - domain.xMin) * 0.08;
    const marginY = (domain.yMax - domain.yMin) * 0.08;
    applyStart({
      x: domain.xMin + marginX + Math.random() * (domain.xMax - domain.xMin - marginX * 2),
      y: domain.yMin + marginY + Math.random() * (domain.yMax - domain.yMin - marginY * 2),
    });
  });
  dom.defaultStart.addEventListener("click", () => {
    applyStart({ ...currentLandscape().start });
  });
  dom.lrSlider.addEventListener("input", () => {
    applyLearningRate(sliderToLearningRate(Number(dom.lrSlider.value)));
  });
  dom.lrSlider.addEventListener("change", () => {
    syncUrl();
    announce(`Step size α set to ${formatAlpha(state.config.learningRate)}.`);
  });
  dom.legend.addEventListener("click", handleLegendClick);
  dom.leaderboard.addEventListener("click", handleReadoutClick);
  dom.experimentList.addEventListener("click", handleExperimentClick);
  dom.mapCanvas.addEventListener("click", handleMapClick);
  dom.mapCanvas.addEventListener("pointermove", handleMapPointerMove);
  dom.mapCanvas.addEventListener("pointerleave", hideHover);
  dom.mapCanvas.addEventListener("pointercancel", hideHover);
  dom.mapCanvas.addEventListener("keydown", handleMapKeyDown);
  dom.mapCanvas.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown Home");

  rebuildLegend();
  rebuildReadouts();
  paintSlider();
  paintMapHeader();
  paintPlayback();
  paintMap();
  mapView.resize();
  paintLiveDom(true);

  if (typeof window.ResizeObserver === "function") {
    const observer = new ResizeObserver(scheduleResize);
    observer.observe(dom.mapCanvas);
    observer.observe(dom.lossChart);
  }
  window.addEventListener("resize", scheduleResize);

  if ("fonts" in document) {
    void document.fonts.ready.then(() => {
      paintChart();
    });
  }

  if (pendingAutoRun) {
    if (typeof window.IntersectionObserver === "function") {
      const autoObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            autoObserver.disconnect();
            startInitialRun();
          }
        },
        { threshold: 0.25 },
      );
      autoObserver.observe(dom.mapStage);
    } else {
      startInitialRun();
    }
  }
}
