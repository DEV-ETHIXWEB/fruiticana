import { readStored, writeStored } from "./storage";

/**
 * The reader's display settings, chosen in the accessibility panel. Each one is an attribute
 * on <html> (`data-a11y-*`) that globals.css responds to, and the set is remembered on this
 * device only (localStorage; described in the privacy policy). `a11yBoot` puts them back
 * before the first paint of every page, so a page never flashes in its default look.
 */
export const A11Y_KEY = "fr-a11y";
export const TEXT_STEPS = 3;

/** On/off settings. The reading guide is drawn by the panel; the rest are pure CSS. */
export const A11Y_TOGGLES = ["contrast", "links", "font", "spacing", "motion", "cursor", "guide"] as const;
export type A11yToggle = (typeof A11Y_TOGGLES)[number];
/** `text` is 0 (normal) to TEXT_STEPS (largest). */
export type A11ySettings = { text: number } & Record<A11yToggle, boolean>;

export const A11Y_DEFAULTS: A11ySettings = { text: 0, contrast: false, links: false, font: false, spacing: false, motion: false, cursor: false, guide: false };

const CHANGE = "fr-a11y-change";

/** Settings from storage; anything unknown or malformed falls back to the default. */
export function readA11y(): A11ySettings {
  const out = { ...A11Y_DEFAULTS };
  try {
    const raw = JSON.parse(readStored(A11Y_KEY) ?? "{}") as Record<string, unknown>;
    if (Number.isInteger(raw.text)) out.text = Math.min(TEXT_STEPS, Math.max(0, raw.text as number));
    for (const k of A11Y_TOGGLES) out[k] = raw[k] === true;
  } catch {
    /* unreadable: defaults */
  }
  return out;
}

export function applyA11y(s: A11ySettings) {
  const root = document.documentElement;
  const set = (name: string, value: string | null) => (value ? root.setAttribute(`data-a11y-${name}`, value) : root.removeAttribute(`data-a11y-${name}`));
  set("text", s.text ? String(s.text) : null);
  for (const k of A11Y_TOGGLES) set(k, s[k] ? "on" : null);
  writeStored(A11Y_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(CHANGE));
}

export function onA11yChange(cb: () => void) {
  window.addEventListener(CHANGE, cb);
  return () => window.removeEventListener(CHANGE, cb);
}

/** The reader stopped motion in the panel. */
export const motionStopped = () => document.documentElement.hasAttribute("data-a11y-motion");
/** Same, or their system asks for less motion. For event handlers; components use useStill.ts. */
export const prefersStill = () => motionStopped() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Inline, first in <body>: restores the settings before anything is painted. */
export const a11yBoot = `(function(){try{var s=JSON.parse(localStorage.getItem("${A11Y_KEY}")||"{}"),r=document.documentElement,t=Math.min(${TEXT_STEPS},s.text|0);if(t>0)r.setAttribute("data-a11y-text",t);${JSON.stringify(A11Y_TOGGLES)}.forEach(function(k){if(s[k]===true)r.setAttribute("data-a11y-"+k,"on")})}catch(e){}})()`;
