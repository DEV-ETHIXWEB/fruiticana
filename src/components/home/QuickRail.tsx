"use client";

import { useEffect, useState } from "react";
import Link from "@/i18n/Link";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";

/**
 * Homepage only: "Weekly Specials" (green) and "Store Locations" (red), the same colours as the
 * header buttons. Phones and tablets: two 52px-high buttons along the bottom, between the
 * accessibility and assistant buttons (WidgetDock). From 1024px: two 44px tabs on the left edge,
 * sized to the page gutter so they never cover content. They slide in once the visitor scrolls
 * past the hero (where the header and hero buttons already offer both) and slide away over the
 * footer, which has its own links. scripts/qa-rail.mjs checks both layouts. Hidden ones are
 * inert (not focusable, not read out).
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
    "flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 text-white ring-2 ring-cream shadow-[0_10px_28px_-8px_rgba(0,40,18,0.55)] transition-[background-color,scale] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:h-auto lg:w-11 lg:flex-none lg:justify-start lg:gap-2 lg:rounded-l-none lg:px-0 lg:pt-2.5 lg:pb-3 lg:ring-0";
  const short = "max-w-full truncate text-[min(0.8rem,3.9vw)] leading-tight font-semibold lg:hidden";
  const long = "hidden text-[0.85rem] leading-none font-semibold whitespace-nowrap [writing-mode:vertical-rl] rotate-180 lg:block";
  const items = [
    { href: "/flyers", track: "Weekly Specials", icon: "flyer", color: "bg-leaf hover:bg-forest", short: t.common.specials, long: t.common.weeklySpecials },
    { href: "/storefinder", track: "Store Locations", icon: "pin", color: "bg-chili hover:bg-chili-deep", short: t.common.locations, long: t.home.quickRailStores },
  ] as const;

  return (
    <nav
      aria-label={t.home.quickRail}
      data-qa-rail="quick"
      inert={!shown}
      aria-hidden={!shown}
      className={`fixed right-[92px] bottom-[max(1rem,env(safe-area-inset-bottom))] left-[80px] z-30 mx-auto flex max-w-[22rem] gap-2 transition-[translate,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none lg:top-1/2 lg:right-auto lg:bottom-auto lg:left-0 lg:mx-0 lg:-translate-y-1/2 lg:flex-col print:hidden ${
        shown ? "opacity-100" : "pointer-events-none translate-y-[calc(100%+2rem)] opacity-0 lg:-translate-x-full"
      }`}
    >
      {items.map((item) => (
        <Link key={item.href} href={item.href} data-track="Quick tab" data-track-tab={item.track} className={`${tab} ${item.color}`}>
          <Icon name={item.icon} className="size-5 shrink-0" strokeWidth={2} />
          <span className={short}>{item.short}</span>
          <span className={long}>{item.long}</span>
        </Link>
      ))}
    </nav>
  );
}
