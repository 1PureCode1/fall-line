# Changelog

All notable changes to Fall Line are recorded here. The project follows
[Semantic Versioning](https://semver.org/).

## [0.2.0] — 2027-01-01

### Added

- One-click versions of the field-guide experiments. Each loads its terrain, recommended step size, walker set and focus into the playground, then runs.
- A visible summary of the race on the map and a focused hand-off to the last active walker. The automatic first run now pauses when only one walker remains.
- A primer paragraph explaining shared α versus effective step size, plus the settled/off-map/horizon vocabulary.
- A static WebP hero plate, a 1200×630 social card, canonical/Open Graph/Twitter metadata, package repository links and a source link in the colophon.
- Browser end-to-end tests with axe-core and Chrome, a dedicated CI step and a test README.

### Changed

- The first run waits until the map scrolls into view; reduced-motion and snapshot links still start paused.
- Hiding a walker no longer resets the race. It leaves the map and readouts, keeps its place and returns in step when shown again.
- Keyboard focus stays on the legend toggle after a walker is hidden, and moves to **Run again** after the final manual Step.
- Line patterns are now distinct for all six walkers and the loss chart marks each curve endpoint with its glyph.
- The observation sheet uses a true two-column grid at tablet widths, with the chart spanning both columns.
- Small functional type was raised, mobile tap targets were brought to 44px, and the running **Pause** button now meets WCAG AA contrast.
- The loss chart no longer draws a duplicate midpoint tick at steps 0 and 1 and exposes a richer accessible summary.
- Updated documentation, test counts, screenshots and deployment notes for the live repository.

### Fixed

- Hidden walkers previously disappeared until a reload because toggling reset the entire run.
- Keyboard focus dropped to the page body after toggling a walker and after the final Step.
- The paused/running contrast mismatch on the primary button.
- Empty space beside the loss chart in the 761–980px observation layout.

## [0.1.0] — 2027-01-01

### Added

- An interactive topographic map with six optimizers and five loss landscapes.
- A focused field-note panel, live readouts, a log-scale loss chart and keyboard-accessible drop-point control.
- Shareable URL snapshots that include terrain, step size, start point, visible walkers, focus and iteration.
- Static field-guide sections with all update rules, landscape formulas and suggested experiments.
- A small pure math core with analytic gradients, status handling and 102 unit tests.
- CI, GitHub Pages deployment, issue templates, community files and a contributor guide.
