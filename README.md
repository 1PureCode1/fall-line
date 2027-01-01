# Fall Line

**Every descent has a line.**

An interactive field guide to gradient descent — six optimizers, five loss landscapes, one shared drop point. No account, no backend, no third-party requests.

[![License: MIT](https://img.shields.io/badge/license-MIT-db4b2d.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.1-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/tested%20with-Vitest-102%20tests-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

![The Fall Line landing page](docs/hero.png)

In skiing, the **fall line** is the steepest way down a slope. In optimization, it is the direction of the negative gradient — the way a ball would roll if the ground were smooth enough to listen. Finding the shortest way _through_ a valley is another question entirely.

Fall Line makes that question tangible. Pick a landscape, set a step size, choose a place to drop the walkers, and watch six classic optimizers write their histories across a topographic map. There is a field guide for the maths, a live readout for every walker, and a shareable link for the exact moment you want to talk about.

## The playground

![Fall Line playground, paused at step 120 on The Bowl](docs/playground.png)

<sub>Paused at step 120 on The Bowl. The focused walker is Vanilla SGD, the blue loop is Momentum overshooting, and the log-scale loss chart below tracks the whole race. Click any readout to read its field note.</sub>

![Six optimizer trajectories unfolding across The Bowl](docs/demo.gif)

<sub>The default race, sampled at steps 0, 12, 25, 40, 60, 85, 115, 150, 200, 300, 420 and 600.</sub>

### What you can do

- **Race six optimizers** on the same landscape from the same drop point with the same learning rate: Vanilla SGD, Momentum, Nesterov Accelerated, AdaGrad, RMSProp and Adam.
- **Choose from five terrains**, each with an analytic gradient: The Bowl, The Saddle, The Ravine (Rosenbrock), The Pockets (Himmelblau) and The Ripples.
- **Move the drop point** by clicking the map, or focus the map and use the arrow keys. Hold <kbd>Shift</kbd> for finer steps and press <kbd>Home</kbd> to return to the default.
- **Tune α** on a logarithmic slider. Every landscape has its own sensible starting value.
- **Show and hide walkers** with the chips under the map. At least one walker always stays on the sheet.
- **Read the field notes.** Focus a readout and the note interprets the latest step, the loss trend, zig-zagging, overshoots and quiet gradients.
- **Step by hand** with `Step`, pause and continue, or reset every trail to the drop point.
- **Copy a link** that captures the terrain, step size, drop point, visible walkers, focused walker and exact step. Opening a snapshot link starts paused at that step.
- **Go deeper** with the field guide: all six update rules, all five formulas, three concrete experiments and a short explanation of how to read a contour map.

The default view starts on The Bowl with all six walkers. The playground auto-runs once on load; press `Pause`, or disable animations at the OS level to start paused.

## Quick start

Requires **Node.js 22.12 or newer** and npm.

From the project root:

```sh
npm install
npm run dev
```

Vite prints a local URL, usually `http://localhost:5173`. No environment variables, API keys or services are needed.

```sh
npm run build     # typecheck and build to dist/
npm run preview   # serve the production build
npm test          # run the Vitest suite once
npm run check     # lint, typecheck, test and build
```

## Controls

| Action                 | How                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Move the drop point    | Click or tap the map. With the map focused, use arrow keys (hold <kbd>Shift</kbd> for finer movement) or press <kbd>Home</kbd> to reset. |
| Change terrain         | Choose one of the five tabs in the Terrain strip. Each terrain restores its own start point and recommended α.                           |
| Change step size       | Drag or use the arrow keys on the step-size slider. Changing α clears the trails and keeps the current play/pause state.                 |
| Hide or show a walker  | Click a chip in the Walkers legend. A hidden walker's line and marker disappear from the map and readouts.                               |
| Read a field note      | Click a row in Readouts. The focused walker is drawn more prominently and its update rule is shown under the note.                       |
| Run / pause / continue | The primary button. After a run finishes it becomes **Run again**.                                                                       |
| Step                   | While paused, advance every active walker by one iteration.                                                                              |
| Reset                  | Return every walker to the current drop point and stop.                                                                                  |
| Copy link              | Copies the current configuration plus the exact step to the clipboard.                                                                   |

## Under the hood

All six optimizers share the same learning rate `α`, the same drop point and the same step budget. Each uses its own usual hyperparameters:

| Walker               | Update                                                               | Fixed constants                                            |
| -------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Vanilla SGD          | θ ← θ − α∇f(θ)                                                       | —                                                          |
| Momentum             | v ← βv − α∇f(θ); θ ← θ + v                                           | β = 0.9                                                    |
| Nesterov Accelerated | θ̃ ← θ + βv; v ← βv − α∇f(θ̃); θ ← θ + v                               | β = 0.9                                                    |
| AdaGrad              | G ← G + (∇f)²; θ ← θ − α∇f / (√G + ε)                                | ε = 1e−8                                                   |
| RMSProp              | s ← ρs + (1 − ρ)(∇f)²; θ ← θ − α∇f / (√s + ε)                        | ρ = 0.9, ε = 1e−8                                          |
| Adam                 | m ← β₁m + (1 − β₁)∇f; s ← β₂s + (1 − β₂)(∇f)²; θ ← θ − αm̂ / (√ŝ + ε) | β₁ = 0.9, β₂ = 0.999, ε = 1e−8; m̂ and ŝ are bias-corrected |

The five terrains:

| Terrain     | Formula                                        | Character                                                                                                     |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| The Bowl    | `f(x, y) = ½x² + 3y²`                          | One wide, well-conditioned minimum at (0, 0).                                                                 |
| The Saddle  | `f(x, y) = x² − y² + ¼y⁴ + 1`                  | A pass at the origin and two minima at (0, ±√2). The `+1` lifts the valleys to zero; gradients are unchanged. |
| The Ravine  | `f(x, y) = (1 − x)² + 100(y − x²)²`            | Rosenbrock's long, narrow valley, with its minimum at (1, 1).                                                 |
| The Pockets | `f(x, y) = (x² + y − 11)² + (x + y² − 7)²`     | Himmelblau's four valleys, each with `f = 0`.                                                                 |
| The Ripples | `f(x, y) = ¼(x² + y²) + 2 − 2 cos(2x) cos(2y)` | Many local dips; the global minimum is at (0, 0).                                                             |

Every gradient is analytic and the tests compare it with central finite differences. Optimizer steps are pure functions of state, landscape and learning rate, so trajectories are reproducible and easy to test. A walker is marked:

- **settled** when its gradient norm falls below `0.001`;
- **off map** when a step escapes the sheet or the loss blows past `1e12`;
- **horizon** when it reaches the 600-step budget.

The terrain is computed, not drawn by hand: a robust percentile-clipped log elevation ramp, gradient-based hillshade, and real marching-squares contour lines. The loss chart uses a logarithmic axis and caps its window relative to the starting loss so one divergent walker cannot flatten every other curve.

This is a teaching instrument, not a benchmark. The field notes are heuristic readings of the recorded trajectory; they do not claim to know anything the numbers don't show. The most useful experiment is often the one where a method fails.

## Design and accessibility

The visual language is a cartographer's field guide: warm paper, ink, vermilion markers, and one topographic sheet per terrain. Instrument Serif, DM Sans and JetBrains Mono are self-hosted through Fontsource, so the page loads no external assets at runtime.

- Optimizer identity is never encoded by color alone: every walker has a distinct glyph, and dashed line patterns (Nesterov, AdaGrad, RMSProp, Adam) keep overlapping trails legible.
- Controls use native buttons, radios and a range input with visible focus styles. The map is keyboard-operable; every action has a text label.
- A polite live region announces state changes such as pauses, step changes, copied links and finished runs.
- With `prefers-reduced-motion: reduce`, the page starts paused and transitions are disabled.
- The layout is responsive down to narrow phone widths; the readout sheet, map and controls reflow rather than scroll sideways.
- A local axe-core audit in Chromium reported zero automated violations. The app makes no analytics, account or third-party network calls.

## Project map

```text
src/
  core/        pure math and state: landscapes, optimizers, run ledger, notes,
               URL configuration, limits, formatters, and their tests
  render/      terrain rasterization, elevation ramp, contour tracing, hillshade
  ui/          canvas map, loss chart, glyphs, palettes, icons, field guide, notes
  app.ts       interactive state machine, keyboard/pointer handling, sharing
  main.ts      boot
  styles.css   the whole visual system
docs/          README screenshots and the demo animation
index.html     static page shell and field-guide copy
```

`npm test` runs **102 unit tests in 9 files**. They cover analytic gradients against finite differences, closed-form optimizer steps (including Nesterov's lookahead and Adam's bias correction), status transitions, URL snapshots, contour geometry, hillshading, palette parsing, loss-axis selection, number formatting and field-note copy. The math modules have no DOM dependencies, which is why they can run in Node.

## Publishing to GitHub Pages

The repository is ready to push. The included workflow builds on every push to `main` and deploys `dist/` with GitHub Pages.

1. Create an empty repository on GitHub (for example, `fall-line`). Do not add a README, license or `.gitignore` there; this repository already has them.
2. Push this repository to `main`:

   ```sh
   git remote add origin git@github.com:<your-username>/fall-line.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
4. In **Settings → Security**, enable **Private vulnerability reporting**. This gives `SECURITY.md` its private reporting channel and is also the private contact described in `CODE_OF_CONDUCT.md`.
5. Optional: use `docs/hero.png` as the repository's social preview image, and add a CI status badge now that the repository URL exists.

No path configuration is needed. Vite is set to a relative base, so the same build works at `https://<your-username>.github.io/fall-line/` or at a custom domain.

The first Pages deployment runs on the next push to `main` after the source is set to GitHub Actions. The URL is shown in the workflow's `github-pages` environment.

## Contributing

Issues and pull requests are welcome. Bug reports, math fixes, accessibility improvements, copy edits and new landscape or optimizer ideas are all useful. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and please be kind — see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Security issues should go through [SECURITY.md](SECURITY.md), not a public issue.

If you add an optimizer or landscape, begin with pure functions and tests in `src/core/`, then connect it to the interface.

## License

The source code is released under the [MIT License](LICENSE). The bundled typefaces are distributed under the SIL Open Font License 1.1; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the copyright holders and license texts.

---

<p align="center"><sub>Set in Instrument Serif, DM Sans and JetBrains Mono. Drawn with Canvas 2D. Built with TypeScript, Vite and Vitest. No cookies were harmed in the making of this gradient.</sub></p>
