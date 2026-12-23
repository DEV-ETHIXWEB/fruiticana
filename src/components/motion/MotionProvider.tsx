"use client";

import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { useReducedMotion } from "./useStill";

const loadFeatures = () => import("./features").then((mod) => mod.default);

/**
 * Components animate with the lightweight `m` elements; the animation engine downloads
 * separately once the page is up. `strict` makes a stray full `motion.*` element an error,
 * so the engine never slips back into the first download.
 *
 * `reducedMotion="user"` honours the reader's system setting for every Motion animation.
 * The CSS rule in globals.css only reaches CSS animations and transitions; Motion writes
 * inline styles frame by frame, so without this a reader who asked for less motion still
 * got the full menu wipe and every panel slide. With it, Motion holds transform and opacity
 * at their target and keeps colour and layout changes, which is what the setting asks for.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <MotionConfig reducedMotion={still ? "always" : "user"}>
      <LazyMotion features={loadFeatures} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
