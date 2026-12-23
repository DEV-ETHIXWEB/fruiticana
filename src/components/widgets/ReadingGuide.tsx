"use client";

import { useEffect, useRef } from "react";

/** A soft band across the page that follows the pointer (or the last tap), to keep your line. */
export function ReadingGuide() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (bar.current) bar.current.style.transform = `translate3d(0, ${Math.round(e.clientY)}px, 0)`;
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
    };
  }, []);
  return (
    <div ref={bar} aria-hidden data-reading-guide className="pointer-events-none fixed inset-x-0 top-0" style={{ transform: "translate3d(0, 45vh, 0)" }}>
      <div className="h-11 -translate-y-1/2 border-y-[3px] border-chili bg-turmeric/25" />
    </div>
  );
}
