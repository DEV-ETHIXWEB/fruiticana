import Image from "next/image";

/*
 * Ring geometry, on a 220 x 220 grid: the wordmark runs along a circle of radius 95
 * (circumference 596.9, which is the textLength below, so the lettering closes the circle
 * exactly whatever the font does), a dotted rule sits just outside it at radius 107, the
 * track and the sweeping arc sit at radius 76, and the apple mark sits in the middle. Everything is sized from --lang-ring in globals.css, so the
 * ring scales as one piece.
 */
const PATH = "M 110,15 A 95,95 0 0 1 110,205 A 95,95 0 0 1 110,15";
const RING = "FRUITICANA · HEE JAANA · ".repeat(3);
const LENGTH = 596.9;

/**
 * The loading ring shown while the page changes language (transition.ts). It is on every
 * page, hidden, and raised by data-lang-switch on <html>: a plain inline script can put it
 * up on the arriving page before the first paint, which is what makes the switch look like
 * one continuous animation rather than two pages.
 *
 * Nothing here is interactive or announced: the page change itself is what a screen reader
 * reports, and the ring is only there to cover the seam.
 */
export function LanguageLoader() {
  return (
    <div className="lang-loader" aria-hidden="true" data-qa-i18n-skip>
      <div className="lang-loader-veil" />
      <div className="lang-loader-core">
        <div className="lang-loader-ring">
          <span className="lang-loader-glow" />
          {/* the track the arc runs on */}
          <svg viewBox="0 0 220 220" fill="none">
            <circle cx="110" cy="110" r="76" stroke="currentColor" strokeWidth="1" className="text-cream/15" />
            <circle cx="110" cy="110" r="107" stroke="currentColor" strokeWidth="0.75" strokeDasharray="1 7" strokeLinecap="round" className="text-cream/25" />
          </svg>
          {/* the wordmark, turning slowly */}
          <svg viewBox="0 0 220 220" className="lang-loader-type">
            <defs>
              <path id="lang-loader-path" d={PATH} />
            </defs>
            <text>
              <textPath href="#lang-loader-path" textLength={LENGTH} lengthAdjust="spacing">
                {RING}
              </textPath>
            </text>
          </svg>
          {/* the sweep, turning fast, with a bead at its head */}
          <svg viewBox="0 0 220 220" fill="none" className="lang-loader-arc">
            <circle cx="110" cy="110" r="76" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="110" cy="34" r="3.1" fill="currentColor" stroke="none" />
          </svg>
          <span className="lang-loader-mark">
            <Image src="/brand/apple.svg" alt="" width={93} height={118} unoptimized loading="eager" draggable={false} />
          </span>
        </div>
        {/* the language being opened, in its own script; the attribute is set on click */}
        <p className="lang-loader-name">
          <span data-to="en">English</span>
          <span data-to="pa" lang="pa">
            ਪੰਜਾਬੀ
          </span>
        </p>
      </div>
    </div>
  );
}
