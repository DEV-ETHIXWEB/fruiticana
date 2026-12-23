"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";
import { onA11yChange, prefersStill } from "@/lib/a11y";
import { readStored, writeStored } from "@/lib/storage";
import { track } from "@/lib/track";

// Each panel downloads the first time it is opened: a page nobody asks for help on only
// carries the two buttons.
const AccessibilityPanel = dynamic(() => import("./AccessibilityPanel").then((m) => m.AccessibilityPanel), { ssr: false });
const AssistantPanel = dynamic(() => import("./AssistantPanel").then((m) => m.AssistantPanel), { ssr: false });
const ReadingGuide = dynamic(() => import("./ReadingGuide").then((m) => m.ReadingGuide), { ssr: false });

type Which = "a11y" | "chat";

/** How long after a conversation is closed the assistant checks in, and how long its bubble stays. */
const CHECK_IN = 25_000;
const BUBBLE = 20_000;
/** Checking in more often than this per visit would be pestering. */
const MAX_CHECK_INS = 2;
const SEEN_KEY = "fruiticana:assistant-seen";

/** Two short buzzes on phones that can (Android; iPhones don't offer it to websites), unless motion is off. */
export function buzz() {
  if (!prefersStill() && "vibrate" in navigator && navigator.userActivation?.hasBeenActive) navigator.vibrate([70, 60, 70]);
}

/**
 * The two help buttons on every page: accessibility options (bottom left) and the website
 * assistant (bottom right). One panel is open at a time; both stay mounted once opened, so
 * a conversation or a page being read aloud carries on when the panel is closed. Below the
 * header, menu and flyer reader (z-40), and left out of print.
 */
export function WidgetDock({ phone }: { phone: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<Which | null>(null);
  const [loaded, setLoaded] = useState<Record<Which, boolean>>({ a11y: false, chat: false });
  const buttons = useRef<Record<Which, HTMLButtonElement | null>>({ a11y: null, chat: null });
  const guide = useSyncExternalStore(onA11yChange, () => document.documentElement.hasAttribute("data-a11y-guide"), () => false);

  /** Check-ins so far, whether the latest is unread, and whether its bubble is showing. */
  const [nudges, setNudges] = useState(0);
  const [unread, setUnread] = useState(false);
  const [bubble, setBubble] = useState(false);
  /** Dismissed: no more check-ins this visit. */
  const muted = useRef(false);
  const talked = useRef(false);
  // Until the assistant is first opened its welcome is waiting, so the bell shows then too.
  const neverOpened = useSyncExternalStore(() => () => {}, () => readStored(SEEN_KEY) === null, () => false) && !loaded.chat;
  const bell = open !== "chat" && (unread || neverOpened);

  // A conversation closed part-way: one gentle "are you still there?" a little later.
  useEffect(() => {
    if (open || muted.current || !talked.current || nudges >= MAX_CHECK_INS) return;
    const checkIn = () => {
      if (document.hidden) return document.addEventListener("visibilitychange", checkIn, { once: true });
      talked.current = false;
      setNudges((n) => n + 1);
      setUnread(true);
      setBubble(true);
      buzz();
      track("Assistant check-in");
    };
    const timer = setTimeout(checkIn, CHECK_IN);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkIn);
    };
  }, [open, nudges]);

  useEffect(() => {
    if (!bubble) return;
    const timer = setTimeout(() => setBubble(false), BUBBLE);
    return () => clearTimeout(timer);
  }, [bubble]);

  const toggle = (which: Which) => {
    const next = open === which ? null : which;
    setOpen(next);
    if (next) setBubble(false);
    if (next === "chat") {
      setUnread(false);
      writeStored(SEEN_KEY, "1");
    }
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
    "fixed bottom-[max(1rem,env(safe-area-inset-bottom))] grid place-items-center rounded-full bg-forest text-cream ring-2 ring-cream shadow-[0_12px_28px_-10px_rgb(0_40_18/0.7)] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-leaf active:translate-y-0 active:scale-95 lg:bottom-6";

  return (
    <div data-widget-dock className="relative z-40 print:hidden">
      <button
        ref={(el) => void (buttons.current.a11y = el)}
        type="button"
        onClick={() => toggle("a11y")}
        aria-expanded={open === "a11y"}
        aria-label={t.a11y.open}
        title={t.a11y.open}
        className={`${button} left-4 h-[52px] w-[52px] lg:left-6`}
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
        aria-label={unread && open !== "chat" ? `${t.assistant.open}. ${t.assistant.unread}` : t.assistant.open}
        title={t.assistant.open}
        className={`${button} right-4 h-[64px] w-[64px] lg:right-6 ${bubble ? "widget-buzz" : ""}`}
      >
        {open === "chat" ? (
          <Icon name="close" className="size-[28px]" strokeWidth={2} />
        ) : (
          <svg viewBox="0 0 24 24" className="size-[34px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M20.5 11.6c0 4.2-3.8 7.6-8.5 7.6-1.1 0-2.2-.2-3.2-.55L4 20.3l1.35-3.9A7.2 7.2 0 0 1 3.5 11.6C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.6Z" />
            <path d="M8.4 11.7h.01M12 11.7h.01M15.6 11.7h.01" strokeWidth={2.5} />
          </svg>
        )}
        {bell && (
          <span aria-hidden className={`absolute -top-1 -right-1 grid size-6 place-items-center rounded-full bg-chili text-white ring-2 ring-cream ${bubble ? "widget-bell" : ""}`}>
            <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3.5a5.6 5.6 0 0 0-5.6 5.6c0 5-2 6.4-2 6.4h15.2s-2-1.4-2-6.4A5.6 5.6 0 0 0 12 3.5Z" />
              <path d="M10 19a2.2 2.2 0 0 0 4 0" fill="none" strokeWidth={2.2} />
            </svg>
          </span>
        )}
      </button>
      <p role="status" className="sr-only">
        {bubble && t.assistant.nudge}
      </p>
      {bubble && (
        <div className="widget-panel fixed right-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+78px)] w-[min(19rem,calc(100vw-2rem))] rounded-[1.25rem] rounded-br-md bg-white p-4 text-ink shadow-[0_24px_60px_-20px_rgb(0_40_18/0.6)] ring-1 ring-ink/10 lg:right-6 lg:bottom-[104px]">
          <p className="pr-9 text-[0.95rem] leading-snug">{t.assistant.nudge}</p>
          <button type="button" onClick={() => toggle("chat")} className="mt-3 min-h-11 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-leaf">
            {t.assistant.nudgeOpen}
          </button>
          <button
            type="button"
            onClick={() => {
              setBubble(false);
              setUnread(false);
              muted.current = true;
              buttons.current.chat?.focus({ preventScroll: true });
            }}
            aria-label={t.assistant.nudgeClose}
            className="absolute top-1.5 right-1.5 grid size-10 place-items-center rounded-full text-ink/70 hover:bg-ink/5"
          >
            <Icon name="close" className="size-4" strokeWidth={2} />
          </button>
        </div>
      )}
      {loaded.a11y && <AccessibilityPanel open={open === "a11y"} onClose={close} />}
      {loaded.chat && <AssistantPanel open={open === "chat"} onClose={close} phone={phone} nudges={nudges} onAsk={() => (talked.current = true)} />}
      {guide && <ReadingGuide />}
    </div>
  );
}

/** Shared look of both panels: above their button, never taller or wider than the screen. */
const panel =
  "widget-panel fixed flex max-h-[calc(100dvh-200px)] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.5rem] bg-cream text-ink shadow-[0_30px_80px_-24px_rgb(0_40_18/0.6)] ring-1 ring-ink/10";
export const panelClass = {
  a11y: `${panel} bottom-[calc(max(1rem,env(safe-area-inset-bottom))+64px)] left-4 lg:bottom-[92px] lg:left-6`,
  chat: `${panel} bottom-[calc(max(1rem,env(safe-area-inset-bottom))+76px)] right-4 lg:right-6 lg:bottom-[102px]`,
};
