/** Tiny DOM helpers used by the interface; no framework, no magic. */

export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Expected an element with id "${id}"`);
  }
  return element as T;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined && className !== "") {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/** An empty inline span whose markup we control (icons, glyphs, badges). */
export function iconHost(className: string, markup: string): HTMLSpanElement {
  const host = el("span", className);
  host.setAttribute("aria-hidden", "true");
  host.innerHTML = markup;
  return host;
}
