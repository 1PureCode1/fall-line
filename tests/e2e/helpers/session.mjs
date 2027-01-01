const DEFAULT_TIMEOUT = 10_000;

function normalizeText(value) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

async function nextFrames(page, count = 2) {
  await page.evaluate(async (frameCount) => {
    await document.fonts.ready;
    for (let index = 0; index < frameCount; index += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, count);
}

/**
 * Open the production app in a fresh tab. Console errors and page errors are
 * collected for the whole lifetime of the tab and asserted after each test.
 */
export async function openPage(
  browser,
  baseUrl,
  {
    path = "/",
    width = 1280,
    height = 900,
    mobile = false,
    reducedMotion = "no-preference",
    label = path,
  } = {},
) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`console.error: ${message.text()}`);
    }
  });

  const url = new URL(path, baseUrl).toString();
  try {
    await page.setViewport({
      width,
      height,
      deviceScaleFactor: 1,
      isMobile: mobile,
      hasTouch: mobile,
    });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: reducedMotion }]);
    const response = await page.goto(url, { waitUntil: "load" });
    if (response === null || !response.ok()) {
      throw new Error(`Opening ${url} returned HTTP ${response?.status() ?? "no response"}.`);
    }
    await nextFrames(page);
    return { page, errors, label: `${label} (${url})` };
  } catch (error) {
    await page.close().catch(() => {});
    throw error;
  }
}

/** Let the browser settle for a test that deliberately asserts inaction. */
export async function idle(page, milliseconds) {
  await page.evaluate(async (duration) => {
    await new Promise((resolve) => setTimeout(resolve, duration));
  }, milliseconds);
}

export async function textContent(page, selector) {
  const text = await page.$eval(selector, (element) => element.textContent ?? "");
  return normalizeText(text);
}

export async function waitForText(page, selector, expected, { timeout = DEFAULT_TIMEOUT } = {}) {
  try {
    await page.waitForFunction(
      (targetSelector, targetText) => {
        const element = document.querySelector(targetSelector);
        if (element === null) {
          return false;
        }
        const normalized = (element.textContent ?? "").replace(/\s+/g, " ").trim();
        return normalized === targetText;
      },
      { timeout, polling: "raf" },
      selector,
      expected,
    );
  } catch (error) {
    throw new Error(`Timed out waiting for ${selector} to show "${expected}".`, { cause: error });
  }
}

export function buttonLabel(page, selector = "#run-button") {
  return textContent(page, `${selector} .button-label`);
}

export function waitForButton(page, label, { timeout = DEFAULT_TIMEOUT } = {}) {
  return waitForText(page, "#run-button .button-label", label, { timeout });
}

export function waitForStep(page, step, { timeout = DEFAULT_TIMEOUT } = {}) {
  return waitForText(page, "#step-count", step, { timeout });
}

export async function waitForRunState(
  page,
  label,
  kind,
  { timeout = DEFAULT_TIMEOUT } = {},
) {
  try {
    await page.waitForFunction(
      (targetLabel, targetKind) => {
        const element = document.querySelector("#run-state");
        return (
          element !== null &&
          (element.textContent ?? "").trim() === targetLabel &&
          element.getAttribute("data-state") === targetKind
        );
      },
      { timeout, polling: "raf" },
      label,
      kind,
    );
  } catch (error) {
    throw new Error(
      `Timed out waiting for the run state to become "${label}" (${kind}).`,
      { cause: error },
    );
  }
}

/**
 * Record every visible transition of the run controls. Some experiments can
 * finish quickly, so the history is a more reliable witness that they started
 * running than a single poll for the transient "Pause" label.
 */
export async function recordRunStates(page) {
  await page.evaluate(() => {
    const state = document.getElementById("run-state");
    const button = document.getElementById("run-button");
    if (state === null || button === null) {
      throw new Error("Run controls are missing from the page.");
    }

    const history = [];
    let previous = "";
    const record = () => {
      const entry = {
        kind: state.getAttribute("data-state") ?? "",
        label: (state.textContent ?? "").trim(),
        button: (button.textContent ?? "").trim(),
      };
      const signature = `${entry.kind}|${entry.label}|${entry.button}`;
      if (signature !== previous) {
        previous = signature;
        history.push(entry);
      }
    };

    window.__fallLineRunHistory = history;
    for (const node of [state, button]) {
      const observer = new MutationObserver(record);
      observer.observe(node, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
    }
    record();
  });
}

export async function readRunStates(page) {
  return page.evaluate(() => window.__fallLineRunHistory ?? []);
}

export async function waitForRecordedRunState(page, kind, { timeout = 5000 } = {}) {
  try {
    await page.waitForFunction(
      (targetKind) =>
        (window.__fallLineRunHistory ?? []).some((entry) => entry.kind === targetKind),
      { timeout, polling: "raf" },
      kind,
    );
  } catch (error) {
    throw new Error(`Timed out waiting for the run to record state "${kind}".`, {
      cause: error,
    });
  }
}
