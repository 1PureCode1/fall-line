import { accessSync, constants, existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import puppeteer from "puppeteer-core";

const COMMAND_NAMES = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
  "chrome",
];

/**
 * Common installation paths, including those used by GitHub's ubuntu-latest
 * runner. Explicit environment overrides are handled separately below.
 */
function wellKnownPaths() {
  const paths = [
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/opt/google/chrome/chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];

  if (process.platform === "win32") {
    const roots = [
      process.env.PROGRAMFILES,
      process.env["PROGRAMFILES(X86)"],
      process.env.LOCALAPPDATA,
    ].filter(Boolean);
    for (const root of roots) {
      paths.push(
        join(root, "Google", "Chrome", "Application", "chrome.exe"),
        join(root, "Chromium", "Application", "chrome.exe"),
      );
    }
  }

  return paths;
}

function isExecutable(filePath) {
  if (!existsSync(filePath)) {
    return false;
  }
  if (process.platform === "win32") {
    return true;
  }
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findOnPath() {
  const searchPath = process.env.PATH;
  if (searchPath === undefined || searchPath === "") {
    return undefined;
  }

  const extensions =
    process.platform === "win32"
      ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").filter(Boolean)
      : [""];

  for (const name of COMMAND_NAMES) {
    for (const directory of searchPath.split(delimiter)) {
      if (directory === "") {
        continue;
      }
      for (const extension of extensions) {
        const candidate = join(directory, `${name}${extension}`);
        if (isExecutable(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

/**
 * Find a system Chrome/Chromium for puppeteer-core. The browser is deliberately
 * not bundled: CI runners provide it, and local developers already have it.
 * CHROME_PATH (or PUPPETEER_EXECUTABLE_PATH) takes precedence, so a browser in
 * a non-standard location is always discoverable.
 */
export function findChromeExecutable() {
  const overrideNames = ["CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"];
  for (const name of overrideNames) {
    const value = process.env[name]?.trim();
    if (value) {
      if (!isExecutable(value)) {
        throw new Error(
          `${name} is set to "${value}", but that is not an executable file. ` +
            "Point it at Chrome or Chromium to run the browser tests.",
        );
      }
      return value;
    }
  }

  const candidates = [...wellKnownPaths()];
  const onPath = findOnPath();
  if (onPath !== undefined) {
    candidates.push(onPath);
  }

  const found = candidates.find(isExecutable);
  if (found !== undefined) {
    return found;
  }

  throw new Error(
    [
      "Could not find Chrome or Chromium for the Fall Line E2E tests.",
      "Install Chrome/Chromium, or set CHROME_PATH to its executable, for example:",
      "  CHROME_PATH=/usr/bin/google-chrome npm run test:e2e",
      "Checked:",
      ...candidates.map((candidate) => `  - ${candidate}`),
    ].join("\n"),
  );
}

export async function launchBrowser() {
  const executablePath = findChromeExecutable();
  try {
    return await puppeteer.launch({
      executablePath,
      headless: true,
      args: [
        // The test environment may be a container running as root. The page is
        // trusted local production output, so the Chrome sandbox is not needed.
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--hide-scrollbars",
        // Keep requestAnimationFrame running at full speed even if a page is
        // considered occluded while other test pages open and close.
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
      ],
    });
  } catch (error) {
    throw new Error(`Could not launch Chrome at ${executablePath}.`, { cause: error });
  }
}
