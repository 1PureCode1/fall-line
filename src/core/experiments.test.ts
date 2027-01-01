import { describe, expect, it } from "vitest";
import { EXPERIMENTS, type Experiment, getExperiment } from "./experiments";
import { getLandscape } from "./landscapes";
import { LR_MAX, LR_MIN } from "./limits";
import { OPTIMIZERS } from "./optimizers";

describe("experiment presets", () => {
  const experiments = EXPERIMENTS as readonly Experiment[];

  it("ships three uniquely named, complete experiments", () => {
    expect(experiments).toHaveLength(3);
    expect(new Set(experiments.map((experiment) => experiment.id)).size).toBe(3);
    for (const experiment of experiments) {
      expect(experiment.title.endsWith(".")).toBe(true);
      expect(experiment.description.length).toBeGreaterThan(20);
      expect(experiment.description.endsWith(".")).toBe(true);
    }
  });

  it("points every preset at a real terrain and a visible, focused walker", () => {
    const optimizerIds = OPTIMIZERS.map((optimizer) => optimizer.id);
    for (const experiment of experiments) {
      const landscape = getLandscape(experiment.terrain);
      expect(landscape.id).toBe(experiment.terrain);
      expect(experiment.visible.length).toBeGreaterThan(0);
      expect(experiment.visible).toEqual(
        optimizerIds.filter((id) => experiment.visible.includes(id)),
      );
      expect(experiment.visible).toContain(experiment.focused);
      const scale = experiment.learningRateScale ?? 1;
      const effectiveRate = landscape.defaultLearningRate * scale;
      expect(effectiveRate).toBeGreaterThanOrEqual(LR_MIN);
      expect(effectiveRate).toBeLessThanOrEqual(LR_MAX);
    }
  });

  it("looks experiments up by id and returns undefined for unknown ids", () => {
    expect(getExperiment("bowl-duel")?.terrain).toBe("bowl");
    expect(getExperiment("missing")).toBeUndefined();
    expect(getExperiment(undefined)).toBeUndefined();
  });
});
