# Contributing to Fall Line

Thanks for taking a look! Fall Line is a small, zero-backend field guide to gradient descent, and contributions of every size are welcome: bug reports, math fixes, accessibility improvements, copy edits, and new ideas alike.

## Local setup

You need [Node.js](https://nodejs.org/) **22.12.0 or newer** and npm. Then:

```sh
npm install
npm run dev
```

Vite prints a local URL, usually `http://localhost:5173`. The app runs entirely in the browser, with no API keys, accounts, or environment variables.

To check the production build locally:

```sh
npm run build
npm run preview
```

## Checks

Run everything before opening a pull request:

```sh
npm run check
```

That runs lint, typecheck, tests, and the production build in order. You can also run them individually:

| Command              | What it does                              |
| -------------------- | ----------------------------------------- |
| `npm run lint`       | Biome lint and formatting checks          |
| `npm run format`     | Apply Biome formatting fixes              |
| `npm run typecheck`  | TypeScript checks with `tsc --noEmit`     |
| `npm test`           | Run the Vitest suite once                 |
| `npm run test:watch` | Watch mode while developing               |
| `npm run test:e2e`   | Build and run the browser suite in Chrome |
| `npm run build`      | Typecheck and build for production        |

CI uses Node 22, installs with `npm ci`, and runs the same checks plus the
browser suite. The browser suite needs Google Chrome or Chromium; it discovers
the usual install locations and honors `CHROME_PATH`. See
[tests/e2e/README.md](tests/e2e/README.md).

## Project shape

The code is split by responsibility so the math stays testable and the rendering stays replaceable:

| Path             | What lives there                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/core/`      | Pure math and state: landscapes, optimizers, the run ledger, field-note copy, URL configuration, limits and formatters, plus tests. No DOM or canvas access. |
| `src/render/`    | Canvas terrain rendering: elevation ramp, marching-squares contours and hillshade.                                                                           |
| `src/ui/`        | Canvas map view, loss chart, glyphs, palettes, icons and the generated field guide.                                                                          |
| `src/app.ts`     | Interactive state machine: controls, keyboard and pointer handling, animation and URL sharing.                                                               |
| `src/main.ts`    | Boot and font/CSS imports.                                                                                                                                   |
| `src/styles.css` | The visual system.                                                                                                                                           |
| `tests/e2e/`     | Browser regression checks and helpers, including the axe-core gate.                                                                                          |
| `docs/`          | Screenshots and the demo animation used by the README.                                                                                                       |

If you add a landscape or optimizer, start with pure functions and tests in `src/core/`, then connect it to the interface.

## Style expectations

- **TypeScript, strict.** Keep types precise, avoid `any`, and prefer small, explicit interfaces (shared shapes live in `src/core/types.ts`).
- **Format with Biome.** Run `npm run format` instead of hand-formatting. `.editorconfig` covers the basics: UTF-8, LF, and two-space indentation.
- **Math stays pure.** Optimizer and landscape code must be deterministic and free of DOM, canvas, and global state. Add tests alongside it as `*.test.ts`.
- **Accessible by default.** Use semantic HTML, label controls, keep focus visible, support keyboard use, and don't encode meaning in color alone. Respect `prefers-reduced-motion` when adding animation.
- **No external network requests.** Fonts are bundled through Fontsource, and everything else should stay local. There is no backend, accounts, or telemetry, so don't add analytics or third-party scripts.
- **Keep dependencies lean.** Prefer a few lines of local code over a new runtime dependency.
- **Use npm and keep the lockfile.** If you add or remove a dependency, commit the updated `package-lock.json` alongside `package.json`.

## Commits and pull requests

- Keep pull requests focused and small enough to review; split unrelated refactors out.
- Use clear commit messages in the imperative mood, for example `Fix Adam bias correction`. Conventional commits are welcome but not required.
- Explain _why_ in the pull request summary, and include before/after screenshots or a short recording for visual changes.
- Add or update tests with the change. A failing test that now passes is the clearest description of a bug fix.
- Fill in the pull request template. Draft pull requests are welcome if you want early feedback.
- No CLA is required. By contributing, you agree that your contribution may be distributed under the project's license.

## Reporting bugs and security issues

- **Bugs and ideas:** open an issue with the matching template. For bugs, include the landscape, optimizer, browser, OS, and steps to reproduce.
- **Security:** follow [SECURITY.md](SECURITY.md) and report privately. Please don't open a public issue for a vulnerability.

Be kind and assume good intent; see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Thanks for helping make Fall Line better.
