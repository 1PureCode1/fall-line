import { LANDSCAPES } from "../core/landscapes";
import { OPTIMIZERS } from "../core/optimizers";
import { el, iconHost } from "./dom";
import { glyphSvg } from "./glyphs";

function padIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

/** Fill the lower-page atlas from the same metadata that drives the playground. */
export function populateFieldGuide(terrainTarget: HTMLElement, walkerTarget: HTMLElement): void {
  const terrainRows = LANDSCAPES.map((landscape, index) => {
    const row = el("li", "terrain-row");
    row.append(el("span", "terrain-row-index", padIndex(index)));

    const copy = el("div", "terrain-row-copy");
    const heading = el("div", "terrain-row-heading");
    heading.append(el("span", "terrain-row-name", landscape.name));
    heading.append(el("span", "terrain-row-feature", landscape.feature));
    copy.append(heading);
    copy.append(el("p", "terrain-row-formula", landscape.formula));
    row.append(copy);
    return row;
  });
  terrainTarget.replaceChildren(...terrainRows);

  const cards = OPTIMIZERS.map((optimizer, index) => {
    const card = el("article", "walker-card");
    card.style.setProperty("--walker-color", optimizer.color);

    const header = el("header", "walker-head");
    header.append(iconHost("walker-glyph", glyphSvg(optimizer.glyph, optimizer.color, 16)));
    const heading = el("div", "walker-heading");
    heading.append(el("span", "walker-index", `${padIndex(index)} / downhill`));
    heading.append(el("h3", "walker-name", optimizer.name));
    header.append(heading);
    card.append(header);

    card.append(el("p", "walker-description", optimizer.description));

    const rule = el("p", "walker-rule");
    rule.append(el("span", "walker-rule-label", "update rule"));
    rule.append(el("code", "walker-rule-code", optimizer.rule));
    card.append(rule);
    return card;
  });
  walkerTarget.replaceChildren(...cards);
}
