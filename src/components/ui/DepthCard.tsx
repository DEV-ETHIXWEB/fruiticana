"use client";

import { useRef, type ComponentProps } from "react";
import Link from "@/i18n/Link";

/** Furthest the card leans, in degrees: enough to read as depth, never as a wobble. */
const MAX_TILT = 5;

/**
 * A link card that leans gently towards the cursor, with its content floating a few pixels
 * above the surface (the .depth-* rules in globals.css) and a soft light following the
 * pointer. It never rotates on its own and stays flat on touch screens and for readers who
 * asked for less motion. The pointer position is written to CSS variables once per frame,
 * so React never re-renders while the mouse moves.
 */
export function DepthCard({ className = "", children, ...rest }: ComponentProps<typeof Link>) {
  const el = useRef<HTMLAnchorElement>(null);
  const frame = useRef(0);

  const onPointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== "mouse" || !el.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, top, width, height } = el.current.getBoundingClientRect();
    const x = (e.clientX - left) / width;
    const y = (e.clientY - top) / height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const s = el.current?.style;
      if (!s) return;
      s.setProperty("--rx", `${((0.5 - y) * MAX_TILT * 2).toFixed(2)}deg`);
      s.setProperty("--ry", `${((x - 0.5) * MAX_TILT * 2).toFixed(2)}deg`);
      s.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      s.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      el.current!.dataset.tilt = "";
    });
  };

  const onPointerLeave = () => {
    cancelAnimationFrame(frame.current);
    const node = el.current;
    if (!node) return;
    delete node.dataset.tilt;
    node.style.setProperty("--rx", "0deg");
    node.style.setProperty("--ry", "0deg");
  };

  return (
    <Link ref={el} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} className={`depth-card ${className}`} {...rest}>
      {children}
    </Link>
  );
}
