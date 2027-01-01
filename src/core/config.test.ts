import { describe, expect, it } from "vitest";
import {
  defaultConfig,
  learningRateToSlider,
  parseConfig,
  sliderToLearningRate,
  toQueryString,
} from "./config";
import { getLandscape } from "./landscapes";
import { DEFAULT_TERRAIN, DEFAULT_VISIBLE, LR_MAX, LR_MIN, MAX_STEPS, SLIDER_MAX } from "./limits";
import { OPTIMIZERS } from "./optimizers";

describe("defaultConfig", () => {
  it("uses the default terrain, its start and its recommended step size", () => {
    const config = defaultConfig();
    const landscape = getLandscape(DEFAULT_TERRAIN);
    expect(config.terrain).toBe(DEFAULT_TERRAIN);
    expect(config.learningRate).toBe(landscape.defaultLearningRate);
    expect(config.start).toEqual(landscape.start);
    expect(config.visible).toEqual([...DEFAULT_VISIBLE]);
    expect(config.visible).toEqual(
      OPTIMIZERS.map((optimizer) => optimizer.id).filter((id) => DEFAULT_VISIBLE.includes(id)),
    );
    expect(config.focused).toBe(config.visible[0]);
    expect(config.steps).toBe(0);
  });

  it("can be built around another terrain", () => {
    const config = defaultConfig("pockets");
    expect(config.terrain).toBe("pockets");
    expect(config.start).toEqual(getLandscape("pockets").start);
    expect(config.learningRate).toBe(getLandscape("pockets").defaultLearningRate);
  });
});

describe("parseConfig", () => {
  it("returns defaults for an empty query", () => {
    expect(parseConfig("")).toEqual(defaultConfig());
    expect(parseConfig("?")).toEqual(defaultConfig());
  });

  it("reads a complete hand-written configuration", () => {
    const config = parseConfig(
      "?terrain=pockets&lr=0.006&x=2.5&y=-1.25&methods=adam,sgd&focus=sgd&steps=42",
    );
    expect(config.terrain).toBe("pockets");
    expect(config.learningRate).toBe(0.006);
    expect(config.start).toEqual({ x: 2.5, y: -1.25 });
    expect(config.visible).toEqual(["sgd", "adam"]);
    expect(config.focused).toBe("sgd");
    expect(config.steps).toBe(42);
  });

  it("falls back safely when values are unknown or malformed", () => {
    const config = parseConfig(
      "?terrain=atlantis&lr=oops&x=oops&y=oops&methods=mystery&focus=mystery&steps=oops",
    );
    expect(config).toEqual(defaultConfig());
    expect(parseConfig("?terrain=saddle&x=1").start).toEqual(getLandscape("saddle").start);
  });

  it("clamps numeric values and ignores unknown method names", () => {
    const config = parseConfig(
      "?terrain=bowl&lr=99&x=99&y=-99&methods=adam,unknown,sgd,adam&focus=adam&steps=999999",
    );
    const domain = getLandscape("bowl").domain;
    expect(config.learningRate).toBe(LR_MAX);
    expect(config.start).toEqual({ x: domain.xMax, y: domain.yMin });
    expect(config.visible).toEqual(["sgd", "adam"]);
    expect(config.focused).toBe("adam");
    expect(config.steps).toBe(MAX_STEPS);

    const tiny = parseConfig("?terrain=bowl&lr=-1&steps=-1");
    expect(tiny.learningRate).toBe(LR_MIN);
    expect(tiny.steps).toBe(0);
  });

  it("never removes every optimizer and keeps focus on a visible one", () => {
    const empty = parseConfig("?methods=");
    expect(empty.visible).toEqual([...DEFAULT_VISIBLE]);
    expect(empty.visible.length).toBeGreaterThan(0);

    const hiddenFocus = parseConfig("?methods=sgd,adam&focus=rmsprop");
    expect(hiddenFocus.focused).toBe("sgd");
    expect(hiddenFocus.visible).toContain(hiddenFocus.focused);
  });

  it("restores the terrain's own learning rate when lr is absent", () => {
    const ravine = parseConfig("?terrain=ravine");
    expect(ravine.learningRate).toBe(getLandscape("ravine").defaultLearningRate);
    const bowl = parseConfig("?terrain=bowl");
    expect(bowl.learningRate).toBe(getLandscape("bowl").defaultLearningRate);
  });
});

describe("toQueryString", () => {
  it("round-trips settings and, on request, a step snapshot", () => {
    const config = {
      ...defaultConfig("pockets"),
      learningRate: 0.0042,
      start: { x: 1.23456, y: -0.54321 },
      visible: ["sgd", "adam", "rmsprop"] as const,
      focused: "adam" as const,
      steps: 120,
    };
    const query = toQueryString(config, { includeSteps: true });
    const parsed = parseConfig(`?${query}`);
    expect(parsed.terrain).toBe("pockets");
    expect(parsed.learningRate).toBeCloseTo(0.0042, 6);
    expect(parsed.start.x).toBeCloseTo(1.23456, 5);
    expect(parsed.start.y).toBeCloseTo(-0.54321, 5);
    expect(parsed.visible).toEqual(["sgd", "rmsprop", "adam"]);
    expect(parsed.focused).toBe("adam");
    expect(parsed.steps).toBe(120);
  });

  it("omits steps unless explicitly requested", () => {
    const config = { ...defaultConfig(), steps: 60 };
    expect(toQueryString(config)).not.toContain("steps=");
    expect(toQueryString(config, { includeSteps: true })).toContain("steps=60");

    const zero = { ...defaultConfig(), steps: 0 };
    expect(toQueryString(zero, { includeSteps: true })).toContain("steps=0");
  });
});

describe("learning-rate slider", () => {
  it("maps the endpoints to the allowed range", () => {
    expect(sliderToLearningRate(0)).toBeCloseTo(LR_MIN, 12);
    expect(sliderToLearningRate(SLIDER_MAX)).toBeCloseTo(LR_MAX, 12);
    expect(sliderToLearningRate(-50)).toBeCloseTo(LR_MIN, 12);
    expect(sliderToLearningRate(5000)).toBeCloseTo(LR_MAX, 12);
  });

  it("round-trips realistic step sizes within one slider tick", () => {
    for (const value of [0.0002, 0.0015, 0.006, 0.04, 0.2]) {
      const position = learningRateToSlider(value);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBeLessThanOrEqual(SLIDER_MAX);
      expect(sliderToLearningRate(position)).toBeCloseTo(value, 4);
    }
  });

  it("clamps values outside the allowed range", () => {
    expect(learningRateToSlider(1)).toBe(SLIDER_MAX);
    expect(learningRateToSlider(0.00000001)).toBe(0);
  });
});
