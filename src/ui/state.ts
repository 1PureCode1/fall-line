import { isTerminal, type Run, type RunStatus } from "../core/run";

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  ready: "ready",
  descending: "descending",
  settled: "settled",
  "off-map": "off map",
  horizon: "horizon",
};

export type RunStateKind = "ready" | "running" | "paused" | "done";

export interface RunStateSummary {
  readonly label: string;
  readonly kind: RunStateKind;
}

export function currentStep(runs: readonly Run[]): number {
  let step = 0;
  for (const run of runs) {
    step = Math.max(step, run.state.iteration);
  }
  return step;
}

export function allTerminal(runs: readonly Run[]): boolean {
  return runs.length > 0 && runs.every((run) => isTerminal(run));
}

export function activeRuns(runs: readonly Run[]): Run[] {
  return runs.filter((run) => !isTerminal(run));
}

export function runStateSummary(runs: readonly Run[], playing: boolean): RunStateSummary {
  const step = currentStep(runs);
  if (allTerminal(runs) && step > 0) {
    return { label: "Finished", kind: "done" };
  }
  if (playing) {
    return { label: "Descending", kind: "running" };
  }
  if (step === 0) {
    return { label: "Ready", kind: "ready" };
  }
  return { label: "Paused", kind: "paused" };
}
