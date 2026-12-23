"use client";

import { useReducedMotion as useSystemReducedMotion } from "motion/react";
import { useSyncExternalStore } from "react";
import { onA11yChange, motionStopped } from "@/lib/a11y";

/**
 * Whether to hold still: the reader's system asks for less motion, or they switched motion
 * off in the accessibility panel. Use this instead of Motion's own hook, which only knows
 * about the system setting.
 */
export function useReducedMotion(): boolean {
  const system = useSystemReducedMotion();
  const chosen = useSyncExternalStore(onA11yChange, motionStopped, () => false);
  return Boolean(system) || chosen;
}
