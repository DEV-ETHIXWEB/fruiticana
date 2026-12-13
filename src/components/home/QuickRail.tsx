"use client";

import { useEffect, useState } from "react";
import Link from "@/i18n/Link";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";

/**
 * Homepage only: two slim tabs on the left edge, "Weekly Specials" (green) and "Store Locations"
 * (red), the same colours as the header buttons. They slide in once the visitor scrolls past the
 * hero (where the header and hero buttons already offer both) and slide away over the footer,
 * which has its own links. Mirrors the language tab on the right edge: sized to the page gutter
 * (20px phone, 24px tablet, 44px from 1024px) so it never covers content; scripts/qa-rail.mjs
 * checks that on every viewport. Hidden tabs are inert (not focusable, not read out).
 */
export function QuickRail() {
  const { t } = useI18n();
  const [pastHero, setPastHero] = useState(false);
  const [overFooter, setOverFooter] = useState(false);

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const footer = document.querySelector("footer");
    const io = footer ? new IntersectionObserver(([e]) => setOverFooter(e.isIntersecting), { rootMargin: "0px 0px -35% 0px" }) : null;
    if (footer && io) io.observe(footer);
    return () => {
      window.removeEventListener("scroll", onScroll);
      io?.disconnect();
    };
  }, []);

  const shown = pastHero && !overFooter;
  const tab =
    "flex w-5 flex-col items-center gap-2 rounded-r-xl py-3 text-white shadow-[0_10px_28px_-8px_rgba(0,40,18,0.55)] transition-[background-color,transform] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:w-6 lg:w-11 lg:rounded-r-2xl lg:pt-2.5 lg:pb-3";
  const label = "text-[0.72rem] leading-none font-semibold whitespace-nowrap [writing-mode:vertical-rl] rotate-180 sm:text-[0.78rem] lg:text-[0.85rem]";

  return (
    <nav
      aria-label={t.home.quickRail}
      data-qa-rail="quick"
      inert={!shown}
      aria-hidden={!shown}
      className={`fixed top-1/2 left-0 z-30 flex -translate-y-1/2 flex-col gap-2 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none print:hidden ${
        shown ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-full opacity-0"
      }`}
    >
      <Link href="/flyers" data-track="Quick tab" data-track-tab="Weekly Specials" className={`${tab} bg-leaf hover:bg-forest`}>
        <Icon name="flyer" className="hidden size-5 shrink-0 lg:block" strokeWidth={2} />
        <span className={label}>{t.common.weeklySpecials}</span>
      </Link>
      <Link href="/storefinder" data-track="Quick tab" data-track-tab="Store Locations" className={`${tab} bg-chili hover:bg-chili-deep`}>
        <Icon name="pin" className="hidden size-5 shrink-0 lg:block" strokeWidth={2} />
        <span className={label}>{t.home.quickRailStores}</span>
      </Link>
    </nav>
  );
}
