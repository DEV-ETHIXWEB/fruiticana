"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";
import Link from "@/i18n/Link";
import { A11Y_DEFAULTS, A11Y_TOGGLES, applyA11y, onA11yChange, readA11y, TEXT_STEPS, type A11ySettings, type A11yToggle } from "@/lib/a11y";
import { agencyCredit } from "@/lib/site";
import { useReadAloud } from "./useReadAloud";
import { panelClass } from "./WidgetDock";
import { PoweredBy } from "@/components/ui/PoweredBy";

const glyphs: Record<A11yToggle, React.ReactNode> = {
  contrast: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" /></>,
  links: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  font: <path d="M4 18 9 5.5 14 18M5.7 14h6.6M20 12v6M20 15a2.5 2.9 0 1 1-5 0 2.5 2.9 0 0 1 5 0Z" />,
  spacing: <path d="M10 6h10M10 12h10M10 18h10M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2" />,
  motion: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6M14 9v6" /></>,
  cursor: <path d="M6 3.5v14.5l3.9-3.5 2.6 5.7 2.5-1.1-2.6-5.6H18Z" />,
  guide: <path d="M4 6h16M4 18h16M3 10h18v4H3Z" />,
};

// The settings object as a stable snapshot: re-read only when something changes.
let snapshot: A11ySettings | null = null;
const read = () => (snapshot ??= readA11y());
const subscribe = (cb: () => void) =>
  onA11yChange(() => {
    snapshot = null;
    cb();
  });

export function AccessibilityPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const a = t.a11y;
  const s = useSyncExternalStore(subscribe, read, () => A11Y_DEFAULTS);
  const voice = useReadAloud(lang);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) first.current?.focus({ preventScroll: true });
  }, [open]);

  // applied to a copy, so the panel still works where storage is blocked
  const change = (next: Partial<A11ySettings>) => {
    const merged = { ...s, ...next };
    applyA11y(merged);
    snapshot = merged;
  };
  const changed = s.text > 0 || A11Y_TOGGLES.some((k) => s[k]);
  const step = "grid size-11 place-items-center rounded-full bg-forest font-semibold text-cream transition-colors hover:bg-leaf disabled:bg-ink/10 disabled:text-ink/45";

  return (
    <section role="dialog" aria-label={a.title} hidden={!open} className={`${panelClass.a11y}`}>
      <header className="flex items-center justify-between gap-3 bg-forest px-5 py-3.5 text-cream">
        <h2 className="font-display text-xl">{a.title}</h2>
        <button ref={first} type="button" onClick={onClose} aria-label={a.close} className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-cream/15 focus-visible:outline-turmeric">
          <Icon name="close" className="size-5" strokeWidth={2} />
        </button>
      </header>
      <div className="overflow-y-auto overscroll-contain p-5">
        <p className="text-sm text-ink-soft">{a.intro}</p>

        <div role="group" aria-label={a.textSize} className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink/[0.07]">
          <button type="button" onClick={() => change({ text: s.text - 1 })} disabled={s.text === 0} aria-label={a.smaller} className={`${step} text-sm`}>
            A
          </button>
          <p className="text-center" aria-live="polite">
            <span className="block text-sm font-semibold">{a.textSize}</span>
            <span className="block text-sm text-muted">{a.sizeNames[s.text]}</span>
          </p>
          <button type="button" onClick={() => change({ text: s.text + 1 })} disabled={s.text === TEXT_STEPS} aria-label={a.larger} className={`${step} text-xl`}>
            A
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {A11Y_TOGGLES.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={s[k]}
              onClick={() => change({ [k]: !s[k] })}
              // the big cursor needs a mouse, so it is not offered on touch screens
              className={`flex min-h-[4rem] flex-col items-start justify-between gap-1.5 rounded-2xl p-3 text-left pointer-fine:last:col-span-2 text-sm leading-tight font-semibold ring-1 transition-colors ${k === "cursor" ? "pointer-coarse:hidden" : ""} ${
                s[k] ? "bg-forest text-cream ring-forest" : "bg-white text-ink ring-ink/[0.07] hover:ring-leaf"
              }`}
            >
              <span className="flex w-full items-center justify-between">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {glyphs[k]}
                </svg>
                {s[k] && (
                  <svg viewBox="0 0 24 24" className="size-4 text-turmeric" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              {a.toggles[k]}
            </button>
          ))}
        </div>

        {voice.available && (
          <button
            type="button"
            onClick={voice.reading ? voice.stop : voice.start}
            className={`mt-3 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-sm font-semibold ring-1 transition-colors ${voice.reading ? "bg-chili text-white ring-chili" : "bg-white text-forest ring-forest/30 hover:ring-forest"}`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {voice.reading ? <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" /> : <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />}
            </svg>
            {voice.reading ? a.stopReading : a.readAloud}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            voice.stop();
            change(A11Y_DEFAULTS);
          }}
          disabled={!changed && !voice.reading}
          className="mt-2.5 min-h-12 w-full rounded-full bg-turmeric px-5 py-2.5 text-sm font-semibold text-forest-deep transition-colors hover:bg-[#ffe03a] disabled:bg-ink/[0.07] disabled:text-ink/55"
        >
          {a.reset}
        </button>
        <p className="mt-4 text-sm text-ink-soft">
          {a.help}{" "}
          <Link href="/contact" className="font-semibold text-leaf underline underline-offset-2">
            {a.helpLink}
          </Link>
        </p>
        {agencyCredit && (
          <p className="mt-3 flex justify-center border-t border-ink/10 pt-3">
            <PoweredBy label={t.common.poweredBy} />
          </p>
        )}
      </div>
    </section>
  );
}
