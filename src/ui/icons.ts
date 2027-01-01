/** Small hand-drawn interface icons, all on the same 16px grid. */

export type IconName = "play" | "pause" | "step" | "rewind" | "link" | "check";

const ICONS: Record<IconName, string> = {
  play: '<path d="M5.25 3.5 12.6 8l-7.35 4.5Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>',
  pause:
    '<path d="M5.6 3.7v8.6M10.4 3.7v8.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  step: '<path d="M4.4 3.8 9.8 8l-5.4 4.2Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path d="M11.6 3.8v8.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  rewind:
    '<path d="M3.3 6.4A5 5 0 1 1 4.7 11.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M3.1 2.9v3.8h3.8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  link: '<path d="M6.7 9.3a2.7 2.7 0 0 0 3.9 0l1.8-1.8a2.7 2.7 0 0 0-3.8-3.8l-1 .9M9.3 6.7a2.7 2.7 0 0 0-3.9 0L3.6 8.5a2.7 2.7 0 0 0 3.8 3.8l1-.9" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>',
  check:
    '<path d="m3.4 8.3 3 3 6.2-6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function icon(name: IconName, className = ""): string {
  const classes = className === "" ? "icon" : `icon ${className}`;
  return `<svg class="${classes}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
}
