# Browser end-to-end tests

`npm run test:e2e` builds the production app, serves the fresh `dist/` checkout on a local ephemeral port, and drives it with `puppeteer-core` using the system Chrome/Chromium. No browser is downloaded.

## Requirements

- Node.js 22.12 or newer (the repository's `.nvmrc` is `22`).
- Chrome or Chromium installed locally, or in CI.

The suite looks for a browser in this order:

1. `CHROME_PATH` (preferred) or `PUPPETEER_EXECUTABLE_PATH`.
2. Standard Linux, macOS and Windows install locations, including `/usr/bin/google-chrome` and `/usr/bin/google-chrome-stable`.
3. `google-chrome`, `google-chrome-stable`, `chromium` and `chromium-browser` on `PATH`.

If none is found, the suite exits with the list of paths it checked and the `CHROME_PATH` invocation to use.

## Running

```sh
npm run test:e2e
```

Pass a browser at a non-standard location with:

```sh
CHROME_PATH=/path/to/chrome npm run test:e2e
```

The suite lives in `tests/e2e/app.test.mjs`. It covers the first-visit auto-run and AdaGrad auto-pause, Continue to the horizon, paused `?steps=` snapshots, legend toggles preserving the step/readouts/focus, the Ravine experiment preset and URL state, keyboard focus after the final Step, reduced-motion behavior, the 768px observation grid, 320px overflow/touch-target regressions, the paused-page axe-core gate, and the running Pause button's AA contrast.

Every test also fails if its page produces a console error or an uncaught page error.

## How it works

- `helpers/chrome.mjs` locates and launches system Chrome through `puppeteer-core`.
- `helpers/server.mjs` serves `dist/` over `127.0.0.1` on a random port with a small static server. It handles the production build's relative `base: "./"` assets, directory indexes and a navigation fallback to `index.html`; missing asset requests still return 404.
- `helpers/session.mjs` opens a fresh tab per test, captures browser errors, waits for fonts and frames, and provides readable wait helpers.
- `app.test.mjs` starts and stops the static server and browser in Node's test hooks. Every tab is closed after its test, even when an assertion fails.

The axe check runs against the paused `/?steps=120` snapshot and asserts **zero violations**. Axe's `incomplete` color-contrast results are reported as a diagnostic but are not part of the gate.

CI runs `npm run test:e2e` after the existing lint, typecheck, unit-test and build steps on Node 22. The test suite itself runs `npm run build` first, so it can also be run on its own.
