"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";

/** The page's own words, in order: headings, paragraphs and list items people can see. */
function pageText(): string[] {
  const nodes = [...document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3, h4, p, li, dt, dd, blockquote, address)")];
  return nodes
    .filter((el) => el.checkVisibility?.() !== false && !el.closest("[aria-hidden='true'], [inert], form") && !el.querySelector("h1, h2, h3, h4, p, li, dt, dd, blockquote, address"))
    .map((el) => el.innerText.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Reads the page aloud with the device's built-in voices. `available` is false when the
 * browser has no voice for the page's language (common for Punjabi), so the button is only
 * offered where it works. One short piece at a time: Chrome cuts long passages off.
 */
export function useReadAloud(lang: Locale) {
  const [available, setAvailable] = useState(false);
  const [reading, setReading] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const check = () => setAvailable(synth.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang)));
    check();
    synth.addEventListener?.("voiceschanged", check);
    return () => synth.removeEventListener?.("voiceschanged", check);
  }, [lang]);

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel();
    setReading(false);
  }, []);

  const start = () => {
    const synth = window.speechSynthesis;
    const parts = pageText().flatMap((x) => x.match(/[^.!?।]+[.!?।]*\s*/g) ?? [x]);
    if (!parts.length) return;
    synth.cancel();
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
    const voice = voices.find((v) => /[-_]CA$/i.test(v.lang)) ?? voices.find((v) => v.default) ?? voices[0];
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === "pa" ? "pa-IN" : "en-CA";
      if (voice) u.voice = voice;
      if (i === parts.length - 1) u.onend = () => setReading(false);
      synth.speak(u);
    });
    setReading(true);
  };

  // leaving the page stops it
  useEffect(() => stop, [pathname, stop]);

  return { available, reading, start, stop };
}
