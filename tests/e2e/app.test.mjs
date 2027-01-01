import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, afterEach, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./helpers/chrome.mjs";
import { startStaticServer } from "./helpers/server.mjs";
import {
  buttonLabel,
  idle,
  openPage,
  readRunStates,
  recordRunStates,
  textContent,
  waitForButton,
  waitForRecordedRunState,
  waitForRunState,
  waitForStep,
  waitForText,
} from "./helpers/session.mjs";

const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");
const distDirectory = fileURLToPath(new URL("../../dist/", import.meta.url));

const openSessions = [];
let browser;
let server;

before(async () => {
  server = await startStaticServer(distDirectory);
  try {
    browser = await launchBrowser();
  } catch (error) {
    await server.close();
    server = undefined;
    throw error;
  }
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    await server?.close();
  }
});

async function open(options) {
  const session = await openPage(browser, server.baseUrl, options);
  openSessions.push(session);
  return session;
}

afterEach(async () => {
  const sessions = openSessions.splice(0);
  for (const session of sessions) {
    try {
      await session.page.close();
    } catch (error) {
      session.errors.push(`page.close failed: ${error.message}`);
    }
  }
  const failures = sessions.flatMap((session) =>
    session.errors.map((message) => `${session.label}: ${message}`),
  );
  assert.equal(
    failures.length,
    0,
    `Unexpected console or page errors:\n${failures.join("\n")}`,
  );
});

test(
  "auto-play waits for the map viewport, pauses for the last walker, then finishes on Continue",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "auto-run flow",
      path: "/",
      width: 1280,
      height: 600,
    });

    assert.equal(await buttonLabel(page), "Run");
    assert.equal(await textContent(page, "#run-state"), "Ready");
    assert.equal(await textContent(page, "#step-count"), "000");
    assert.equal(await page.$eval("#run-summary", (element) => element.hidden), true);

    const mapStartsBelowTheFold = await page.$eval("#map-stage", (element) => {
      const rect = element.getBoundingClientRect();
      return rect.top >= window.innerHeight || rect.bottom <= 0;
    });
    assert.equal(
      mapStartsBelowTheFold,
      true,
      "test precondition: the map must start below the fold at 1280x600",
    );

    await page.evaluate(() => {
      document.getElementById("map-stage")?.scrollIntoView({ block: "center" });
    });
    await waitForRunState(page, "Descending", "running");
    await waitForRunState(page, "Paused", "paused");
    await waitForButton(page, "Continue");
    await waitForText(page, "#run-summary", "5 finished · AdaGrad still moving");

    const pause = await page.evaluate(() => {
      const summary = document.getElementById("run-summary");
      const focusedReadout = document.querySelector(
        '#leaderboard .readout-row[aria-pressed="true"]',
      );
      return {
        step: Number(document.getElementById("step-count")?.textContent),
        summaryHidden: summary?.hidden,
        summary: (summary?.textContent ?? "").replace(/\s+/g, " ").trim(),
        focus: focusedReadout?.getAttribute("data-optimizer") ?? null,
        noteWalker: (document.getElementById("note-walker")?.textContent ?? "").trim(),
      };
    });
    assert.equal(pause.summaryHidden, false);
    assert.equal(pause.summary, "5 finished · AdaGrad still moving");
    assert.ok(
      pause.step > 0 && pause.step < 600,
      `expected the first-look pause mid-run, got step ${pause.step}`,
    );
    assert.equal(pause.focus, "adagrad");
    assert.match(pause.noteWalker, /AdaGrad/);

    await page.click("#run-button");
    await waitForRunState(page, "Descending", "running");
    await waitForRunState(page, "Finished", "done", { timeout: 15_000 });
    await waitForStep(page, "600");
    await waitForButton(page, "Run again");
    await waitForText(page, "#run-summary", "5 settled · 1 at horizon");
    assert.equal(await page.$eval("#step-button", (element) => element.disabled), true);
    assert.equal(await page.$eval("#run-summary", (element) => element.hidden), false);
  },
);

test(
  "snapshot links always open paused at the requested step",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "snapshot step 120",
      path: "/?steps=120",
      width: 1280,
      height: 900,
    });

    await waitForStep(page, "120");
    assert.equal(await textContent(page, "#run-state"), "Paused");
    assert.equal(await buttonLabel(page), "Continue");
    assert.equal(await page.$$eval("#leaderboard .readout-row", (rows) => rows.length), 6);

    await idle(page, 200);
    assert.equal(await textContent(page, "#step-count"), "120");
    assert.equal(await textContent(page, "#run-state"), "Paused");
    assert.equal(await buttonLabel(page), "Continue");
    assert.equal(new URL(page.url()).searchParams.get("steps"), "120");
  },
);

test(
  "legend toggles keep the step, readouts, and focus without resetting the run",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "legend toggle",
      path: "/?steps=120",
      width: 1280,
      height: 900,
    });
    await waitForStep(page, "120");

    const adamChip = '#legend button[data-optimizer="adam"]';
    await page.click(adamChip);
    await page.waitForFunction(
      () => document.querySelectorAll("#leaderboard .readout-row").length === 5,
      { timeout: 5000, polling: "raf" },
    );

    const hidden = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        readouts: document.querySelectorAll("#leaderboard .readout-row").length,
        legendChips: document.querySelectorAll("#legend button").length,
        adamReadout: document.querySelector('#leaderboard [data-optimizer="adam"]') !== null,
        activeOptimizer: active?.getAttribute("data-optimizer") ?? null,
        activePressed: active?.getAttribute("aria-pressed") ?? null,
      };
    });
    assert.equal(hidden.readouts, 5);
    assert.equal(hidden.legendChips, 6);
    assert.equal(hidden.adamReadout, false);
    assert.equal(hidden.activeOptimizer, "adam");
    assert.equal(hidden.activePressed, "false");
    assert.equal(await textContent(page, "#step-count"), "120");
    assert.equal(await textContent(page, "#run-state"), "Paused");
    assert.equal(await buttonLabel(page), "Continue");

    await page.click(adamChip);
    await page.waitForFunction(
      () => document.querySelectorAll("#leaderboard .readout-row").length === 6,
      { timeout: 5000, polling: "raf" },
    );

    const shown = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        activeOptimizer: active?.getAttribute("data-optimizer") ?? null,
        activePressed: active?.getAttribute("aria-pressed") ?? null,
      };
    });
    assert.equal(shown.activeOptimizer, "adam");
    assert.equal(shown.activePressed, "true");
    assert.equal(await textContent(page, "#step-count"), "120");
    assert.equal(await textContent(page, "#run-state"), "Paused");
    assert.equal(await buttonLabel(page), "Continue");
  },
);

test(
  "the Ravine experiment applies its preset, starts running, and scrolls focus to the map",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "ravine experiment",
      path: "/?steps=120",
      width: 1280,
      height: 900,
    });
    await recordRunStates(page);

    await page.click('#experiment-list .experiment-run[data-experiment="ravine-step"]');
    await page.waitForFunction(
      () => {
        const params = new URLSearchParams(window.location.search);
        return (
          params.get("terrain") === "ravine" &&
          params.get("lr") === "0.003" &&
          params.get("methods") === "sgd,momentum,nesterov" &&
          params.get("focus") === "sgd"
        );
      },
      { timeout: 5000, polling: "raf" },
    );
    await waitForRecordedRunState(page, "running");

    const history = await readRunStates(page);
    assert.ok(
      history.some((entry) => entry.kind === "running" && entry.button === "Pause"),
      `expected the experiment to start running, saw ${JSON.stringify(history)}`,
    );
    assert.equal(await textContent(page, "#terrain-name"), "The Ravine");
    assert.equal(await textContent(page, "#lr-output"), "0.003");
    assert.equal(
      await page.$eval(
        '#terrain-options input[name="terrain"]:checked',
        (input) => input.value,
      ),
      "ravine",
    );
    assert.match(
      (await page.$eval("#map-canvas", (canvas) => canvas.getAttribute("aria-label"))) ?? "",
      /The Ravine/,
    );
    assert.deepEqual(
      await page.$$eval('#legend button[aria-pressed="true"]', (chips) =>
        chips.map((chip) => chip.getAttribute("data-optimizer")),
      ),
      ["sgd", "momentum", "nesterov"],
    );
    assert.equal(await page.$$eval("#leaderboard .readout-row", (rows) => rows.length), 3);

    await page.waitForFunction(
      () => {
        const canvas = document.getElementById("map-canvas");
        if (canvas === null || document.activeElement !== canvas) {
          return false;
        }
        const rect = canvas.getBoundingClientRect();
        return (
          rect.top < window.innerHeight &&
          rect.bottom > 0 &&
          rect.left < window.innerWidth &&
          rect.right > 0
        );
      },
      { timeout: 5000, polling: "raf" },
    );

    const url = new URL(page.url());
    assert.equal(url.searchParams.get("terrain"), "ravine");
    assert.equal(url.searchParams.get("lr"), "0.003");
    assert.equal(url.searchParams.get("methods"), "sgd,momentum,nesterov");
    assert.equal(url.searchParams.get("focus"), "sgd");
    assert.equal(url.searchParams.has("steps"), false);
  },
);

test(
  "the final keyboard Step keeps focus on the Run control",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "final-step focus",
      path: "/?terrain=bowl&methods=adagrad&lr=0.04&steps=599",
      width: 1280,
      height: 900,
    });

    await waitForStep(page, "599");
    assert.equal(await textContent(page, "#run-state"), "Paused");
    assert.equal(await buttonLabel(page), "Continue");
    assert.equal(await page.$eval("#step-button", (element) => element.disabled), false);

    await page.focus("#step-button");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "step-button");
    await page.keyboard.press("Enter");

    await waitForRunState(page, "Finished", "done");
    await waitForStep(page, "600");
    await waitForButton(page, "Run again");
    assert.equal(await page.$eval("#step-button", (element) => element.disabled), true);
    assert.equal(
      await page.evaluate(() => document.activeElement?.id ?? null),
      "run-button",
      "focus must move from the disabled Step button to Run, not fall back to <body>",
    );
  },
);

test(
  "reduced-motion visitors stay paused even after the map scrolls into view",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "reduced motion",
      path: "/",
      width: 1280,
      height: 900,
      reducedMotion: "reduce",
    });

    assert.equal(
      await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
      true,
    );
    await recordRunStates(page);
    await page.evaluate(() => {
      document.getElementById("map-stage")?.scrollIntoView({ block: "center" });
    });
    await idle(page, 250);

    const mapVisible = await page.$eval("#map-stage", (element) => {
      const rect = element.getBoundingClientRect();
      return rect.top < window.innerHeight && rect.bottom > 0;
    });
    assert.equal(mapVisible, true, "the map should be in view for this check");

    const history = await readRunStates(page);
    assert.equal(
      history.some((entry) => entry.kind === "running"),
      false,
      `reduced-motion visitors must not auto-play, saw ${JSON.stringify(history)}`,
    );
    assert.equal(await textContent(page, "#step-count"), "000");
    assert.equal(await textContent(page, "#run-state"), "Ready");
    assert.equal(await buttonLabel(page), "Run");
  },
);

test(
  "at 768px the observations use two columns with a full-width chart",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "768px layout",
      path: "/?steps=120",
      width: 768,
      height: 900,
    });

    const layout = await page.evaluate(() => {
      const rectangle = (selector) => {
        const element = document.querySelector(selector);
        if (element === null) {
          throw new Error(`Missing ${selector}`);
        }
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        };
      };
      const plate = document.querySelector(".observation-plate");
      if (plate === null) {
        throw new Error("Missing .observation-plate");
      }
      const style = getComputedStyle(plate);
      return {
        innerWidth: window.innerWidth,
        display: style.display,
        columns: style.gridTemplateColumns.split(/\s+/).filter(Boolean),
        plate: rectangle(".observation-plate"),
        readouts: rectangle(".readouts-section"),
        note: rectangle(".note-section"),
        chart: rectangle(".chart-section"),
      };
    });
    const summary = JSON.stringify(layout, null, 2);

    assert.equal(layout.innerWidth, 768);
    assert.equal(layout.display, "grid", `expected a grid observation plate:\n${summary}`);
    assert.equal(layout.columns.length, 2, `expected two observation columns:\n${summary}`);
    assert.ok(
      Math.abs(layout.readouts.y - layout.note.y) <= 1,
      `readouts and the field note should sit side by side:\n${summary}`,
    );
    assert.ok(
      layout.chart.y >= Math.max(layout.readouts.bottom, layout.note.bottom) - 1,
      `the chart should sit below both columns:\n${summary}`,
    );
    assert.ok(
      layout.chart.width >= layout.plate.width - 2.5,
      `the chart should span the observation plate:\n${summary}`,
    );
  },
);

test(
  "at 320px nothing overflows horizontally and touch targets stay at least 44px tall",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "320px layout",
      path: "/?steps=120",
      width: 320,
      height: 800,
      mobile: true,
    });

    const metrics = await page.evaluate(() => {
      const selectors = [
        ".playback .button",
        ".terrain-tab",
        ".legend-chip",
        ".mini-button",
        ".experiment-run",
        ".readout-row",
      ];
      const targets = [...document.querySelectorAll(selectors.join(","))].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          label: (element.getAttribute("aria-label") ?? element.textContent ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 60),
          className: element.className,
          height: rect.height,
          width: rect.width,
        };
      });
      return {
        innerWidth: window.innerWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        targets,
      };
    });
    const summary = JSON.stringify(metrics, null, 2);

    assert.equal(metrics.innerWidth, 320);
    assert.ok(
      metrics.documentScrollWidth <= metrics.innerWidth,
      `the document should not overflow at 320px:\n${summary}`,
    );
    assert.ok(
      metrics.bodyScrollWidth <= metrics.innerWidth,
      `the body should not overflow at 320px:\n${summary}`,
    );
    assert.ok(metrics.targets.length > 0, "expected touch targets to be present");
    const undersized = metrics.targets.filter((target) => target.height < 44 - 0.01);
    assert.deepEqual(
      undersized,
      [],
      `touch targets below 44px at 320px:\n${JSON.stringify(undersized, null, 2)}`,
    );
  },
);

test(
  "axe-core reports zero violations on a paused snapshot page",
  { timeout: 30_000 },
  async (context) => {
    const { page } = await open({
      label: "axe audit",
      path: "/?steps=120",
      width: 1280,
      height: 900,
      reducedMotion: "reduce",
    });
    assert.equal(
      await page.$eval("#run-state", (element) => element.getAttribute("data-state")),
      "paused",
    );

    await page.addScriptTag({ path: axePath });
    const audit = await page.evaluate(async () => {
      if (typeof window.axe?.run !== "function") {
        throw new Error("axe-core did not load in the page");
      }
      const results = await window.axe.run(document, {
        resultTypes: ["violations", "incomplete"],
      });
      return {
        violations: results.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          helpUrl: violation.helpUrl,
          nodes: violation.nodes.slice(0, 5).map((node) => ({
            target: node.target,
            failureSummary: node.failureSummary,
          })),
        })),
        incompleteCount: results.incomplete.length,
      };
    });

    // Incomplete color-contrast checks are common on canvas/gradient pages.
    // The gate is specifically about deterministic, complete violations.
    context.diagnostic(`axe incomplete results (not gated): ${audit.incompleteCount}`);
    assert.equal(
      audit.violations.length,
      0,
      `axe-core found violations on the paused page:\n${JSON.stringify(audit.violations, null, 2)}`,
    );
  },
);

test(
  "the running Pause control keeps AA text contrast",
  { timeout: 30_000 },
  async () => {
    const { page } = await open({
      label: "Pause contrast",
      path: "/?steps=120",
      width: 1280,
      height: 900,
    });
    await waitForStep(page, "120");
    await page.click("#run-button");
    await waitForRunState(page, "Descending", "running");
    await waitForButton(page, "Pause");

    // Move off the button so the hover tint is not being measured, then let
    // any background-color transition finish before sampling the colors.
    await page.mouse.move(2, 2);
    const contrast = await page.evaluate(async () => {
      const button = document.getElementById("run-button");
      if (button === null) {
        throw new Error("Missing #run-button");
      }
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      await Promise.all(
        button.getAnimations().map((animation) => animation.finished.catch(() => {})),
      );

      const parseRgb = (value) =>
        (value.match(/[\d.]+/g) ?? []).slice(0, 3).map((channel) => Number(channel));
      const linear = (channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      const luminance = (rgb) =>
        0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
      const style = getComputedStyle(button);
      const foreground = parseRgb(style.color);
      const background = parseRgb(style.backgroundColor);
      const lighter = Math.max(luminance(foreground), luminance(background));
      const darker = Math.min(luminance(foreground), luminance(background));
      return {
        ratio: (lighter + 0.05) / (darker + 0.05),
        foreground: style.color,
        background: style.backgroundColor,
      };
    });
    assert.equal(await buttonLabel(page), "Pause");
    assert.ok(
      contrast.ratio >= 4.5,
      `Pause text contrast is ${contrast.ratio.toFixed(2)}:1 ` +
        `(${contrast.foreground} on ${contrast.background}); expected at least 4.5:1`,
    );
  },
);
