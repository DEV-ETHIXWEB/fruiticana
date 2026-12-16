import Image from "next/image";

/*
 * The seal, on a 220 x 220 grid: the wordmark runs along a circle of radius 92 (circumference
 * 578, which is the textLength below, so the lettering closes the circle exactly whatever the
 * font does), a dotted rule sits just inside it, and the apple (front) or the language name
 * (back) sits in the middle. Sized from --lang-coin in globals.css.
 */
const PATH = "M 110,18 A 92,92 0 0 1 110,202 A 92,92 0 0 1 110,18";
const RING = "FRUITICANA · HEE JAANA · ".repeat(2);
const LENGTH = 578;

function Rim({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 220 220" className="lang-loader-rim" aria-hidden>
      <defs>
        <path id={id} d={PATH} />
      </defs>
      <circle cx="110" cy="110" r="74" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="0.1 7.6" strokeLinecap="round" className="lang-loader-dots" />
      <text>
        <textPath href={`#${id}`} textLength={LENGTH} lengthAdjust="spacing">
          {RING}
        </textPath>
      </text>
    </svg>
  );
}

/**
 * The loading screen shown while the page changes language (transition.ts). Frosted glass
 * over the page with one Fruiticana seal flipping on its vertical axis like a coin: the
 * apple on the front, the language being opened on the back, so the half turn lands on the
 * new language's name.
 *
 * It is on every page, hidden, first in <body>, and raised by data-lang-switch on <html>: a
 * plain inline script can put it up on the arriving page before the first paint, which is
 * what makes the switch look like one continuous animation rather than two pages.
 *
 * Nothing here is interactive or announced: the page change itself is what a screen reader
 * reports, and the loader is only there to cover the seam.
 */
export function LanguageLoader() {
  return (
    <div className="lang-loader" aria-hidden="true" data-qa-i18n-skip>
      <div className="lang-loader-coin">
        <div className="lang-loader-face">
          <Rim id="lang-loader-rim-front" />
          <span className="lang-loader-mark">
            <Image src="/brand/apple.svg" alt="" width={93} height={118} unoptimized loading="eager" fetchPriority="low" draggable={false} />
          </span>
        </div>
        <div className="lang-loader-face lang-loader-back">
          <Rim id="lang-loader-rim-back" />
          {/* the language being opened, in its own script */}
          <p className="lang-loader-name">
            <span data-to="en">English</span>
            <span data-to="pa" lang="pa">
              ਪੰਜਾਬੀ
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
