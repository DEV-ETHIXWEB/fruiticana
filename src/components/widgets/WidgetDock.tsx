"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";
import { onA11yChange } from "@/lib/a11y";
import { track } from "@/lib/track";
import type { Contact } from "./assistant";

// Each panel downloads the first time it is opened: a page nobody asks for help on only
// carries the two buttons.
const AccessibilityPanel = dynamic(() => import("./AccessibilityPanel").then((m) => m.AccessibilityPanel), { ssr: false });
const AssistantPanel = dynamic(() => import("./AssistantPanel").then((m) => m.AssistantPanel), { ssr: false });
const ReadingGuide = dynamic(() => import("./ReadingGuide").then((m) => m.ReadingGuide), { ssr: false });

type Which = "a11y" | "chat";

/**
 * The two help buttons on every page: accessibility options (bottom left) and the website
 * assistant (bottom right). One panel is open at a time; both stay mounted once opened, so
 * a conversation or a page being read aloud carries on when the panel is closed. Below the
 * header, menu and flyer reader (z-40), and left out of print.
 */
export function WidgetDock({ contact }: { contact: Contact }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<Which | null>(null);
  const [loaded, setLoaded] = useState<Record<Which, boolean>>({ a11y: false, chat: false });
  const buttons = useRef<Record<Which, HTMLButtonElement | null>>({ a11y: null, chat: null });
  const guide = useSyncExternalStore(onA11yChange, () => document.documentElement.hasAttribute("data-a11y-guide"), () => false);

  const toggle = (which: Which) => {
    const next = open === which ? null : which;
    setOpen(next);
    if (next) {
      setLoaded((l) => ({ ...l, [which]: true }));
      track(which === "chat" ? "Assistant opened" : "Accessibility opened");
    }
  };

  const close = useCallback(() => {
    setOpen((was) => {
      if (was) buttons.current[was]?.focus({ preventScroll: true });
      return null;
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const button =
    "fixed bottom-[max(1rem,env(safe-area-inset-bottom))] grid h-[52px] w-[52px] place-items-center rounded-full bg-forest text-cream ring-2 ring-cream shadow-[0_12px_28px_-10px_rgb(0_40_18/0.7)] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-leaf active:translate-y-0 active:scale-95 lg:bottom-6";

  return (
    <div data-widget-dock className="relative z-40 print:hidden">
      <button
        ref={(el) => void (buttons.current.a11y = el)}
        type="button"
        onClick={() => toggle("a11y")}
        aria-expanded={open === "a11y"}
        aria-label={t.a11y.open}
        title={t.a11y.open}
        className={`${button} left-4 lg:left-6`}
      >
        <svg viewBox="0 0 24 24" className="size-[30px]" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="4.6" r="1.9" fill="currentColor" stroke="none" />
          <path d="M4.8 8.6c2.3.7 4.7 1.05 7.2 1.05s4.9-.35 7.2-1.05M12 9.7v4.3M8.7 20.5 12 14l3.3 6.5" />
        </svg>
      </button>
      <button
        ref={(el) => void (buttons.current.chat = el)}
        type="button"
        onClick={() => toggle("chat")}
        aria-expanded={open === "chat"}
        aria-label={t.assistant.open}
        title={t.assistant.open}
        className={`${button} right-4 lg:right-6`}
      >
        {open === "chat" ? (
          <Icon name="close" className="size-[24px]" strokeWidth={2} />
        ) : (
          <svg viewBox="0 0 24 24" className="size-[27px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M20.5 11.6c0 4.2-3.8 7.6-8.5 7.6-1.1 0-2.2-.2-3.2-.55L4 20.3l1.35-3.9A7.2 7.2 0 0 1 3.5 11.6C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.6Z" />
            <path d="M8.4 11.7h.01M12 11.7h.01M15.6 11.7h.01" strokeWidth={2.5} />
          </svg>
        )}
      </button>
      {loaded.a11y && <AccessibilityPanel open={open === "a11y"} onClose={close} />}
      {loaded.chat && <AssistantPanel open={open === "chat"} onClose={close} contact={contact} />}
      {guide && <ReadingGuide />}
    </div>
  );
}

/** Shared look of both panels: above their button, never taller or wider than the screen. */
export const panelClass =
  "widget-panel fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+64px)] flex max-h-[calc(100dvh-200px)] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.5rem] bg-cream text-ink shadow-[0_30px_80px_-24px_rgb(0_40_18/0.6)] ring-1 ring-ink/10 lg:bottom-[92px]";
