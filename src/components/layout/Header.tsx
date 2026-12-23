"use client";

import { AnimatePresence, m, useMotionValueEvent, useScroll } from "motion/react";
import { useReducedMotion } from "@/components/motion/useStill";
import Link from "@/i18n/Link";
import { stripLocale } from "@/i18n/config";
import { LanguageSwitcher } from "@/i18n/LanguageSwitcher";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/i18n/I18nProvider";
import { localizedNav, telHref } from "@/lib/site";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Header({ announcement, phone }: { announcement?: { text: string; href?: string }; phone: string }) {
  const { t } = useI18n();
  const items = localizedNav(t);
  // compare against the path without the /pa prefix, so active states work in both languages
  const pathname = stripLocale(usePathname() || "/").path;
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /*
   * MotionConfig's reducedMotion="user" only holds transforms and size still; the menu opens
   * with a clip-path wipe, which it does not cover. A reader who asked for less motion gets
   * the menu simply appearing instead of a circle sweeping across the screen.
   */
  const still = useReducedMotion();
  const wipe = (r: string) => (still ? "circle(150% at calc(100% - 3rem) 2.75rem)" : `circle(${r} at calc(100% - 3rem) 2.75rem)`);

  // The header always stays on screen (Locations / Specials are one tap away); once the page
  // scrolls it condenses into a slimmer bar instead of hiding. It is always the flyer's yellow
  // (the client's request), so the colour logo and dark text work over every page.
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 24));

  // Close menus on navigation (state adjusted during render, no effect round-trip).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobile(false);
    setOpen(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setMobile(false), setOpen(null));
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /*
   * The open menu covers the page. Lock the page behind it, and mark that page `inert`:
   * without it a reader tabbing through the menu carries straight on into the hero, the
   * banner arrows and the footer, none of which they can see. `inert` takes those out of
   * the tab order and out of the accessibility tree at once, and lifts cleanly on close.
   * Written here rather than on each element because they are server-rendered siblings.
   */
  useEffect(() => {
    document.documentElement.style.overflow = mobile ? "hidden" : "";
    const behind = document.querySelectorAll<HTMLElement>("main, footer, nav[data-lang-rail], [data-widget-dock], a[data-skip-link]");
    behind.forEach((el) => (el.inert = mobile));
    return () => {
      document.documentElement.style.overflow = "";
      behind.forEach((el) => (el.inert = false));
    };
  }, [mobile]);

  /*
   * Opening the menu moves focus into it; closing it hands focus back to the button that
   * opened it, but only if the menu had in fact been open: on a fresh page load this effect
   * also runs with the menu closed, and focusing the button there would take the first tab
   * stop away from "Skip to content".
   */
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (mobile) {
      menuRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    } else if (wasOpen.current) {
      // The menu is still on screen while it animates out, so focus may still be on one of
      // its links: move it before that link disappears. Focus that has already gone
      // somewhere else (the reader followed a link, or closed with the button) is left alone.
      const inside = menuRef.current?.contains(document.activeElement) || document.activeElement === document.body;
      if (inside) toggleRef.current?.focus();
    }
    wasOpen.current = mobile;
  }, [mobile]);

  const isActive = (href: string, children?: readonly { href: string }[]) =>
    pathname === href || (href !== "/" && pathname.startsWith(href + "/")) || Boolean(children?.some((c) => pathname === c.href));


  const enter = (label: string) => {
    clearTimeout(closeTimer.current);
    setOpen(label);
  };
  const leave = () => {
    closeTimer.current = setTimeout(() => setOpen(null), 140);
  };

  return (
    <>
      <a href="#main" data-skip-link className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-forest focus:px-5 focus:py-3 focus:text-cream">
        {t.common.skipToContent}
      </a>

      <header className="site-header fixed inset-x-0 top-0 z-50">
        {announcement?.text && !scrolled && (
          <div className="bg-forest text-cream">
            <div className="container-x flex h-9 items-center justify-center gap-3 text-[0.8rem] font-medium">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-turmeric text-turmeric" />
              {announcement.href ? (
                <Link href={announcement.href} className="underline-offset-4 hover:underline">
                  {announcement.text}
                </Link>
              ) : (
                announcement.text
              )}
            </div>
          </div>
        )}

        <div
          className={`transition-[background-color,box-shadow,backdrop-filter] duration-500 ${
            scrolled || open ? "shadow-[0_1px_0_rgb(28_26_21/0.1),0_10px_30px_-18px_rgb(28_26_21/0.45)]" : "shadow-[0_1px_0_rgb(28_26_21/0.08)]"
          } bg-flyer`}
        >
          <div className={`container-x flex items-center justify-between gap-3 transition-[height] sm:gap-6 duration-500 ${scrolled ? "h-[4.25rem]" : "h-20 lg:h-24"}`}>
            <Link href="/" className="relative shrink-0" aria-label={t.common.homeLink}>
              <Logo
                tone="color"
                preload
                className={`nav-logo transition-[width] duration-500 ${scrolled ? "w-[min(172px,44vw)] max-[380px]:w-[39vw] lg:w-[190px]" : "w-[min(196px,44vw)] max-[380px]:w-[39vw] lg:w-[244px] xl:max-2xl:w-[210px]"}`}
              />
            </Link>

            <nav aria-label={t.header.primaryNav} data-nav-wide className="hidden xl:block">
              <ul className="flex items-center gap-0.5">
                {items.map((item) => {
                  const children = "children" in item ? item.children : undefined;
                  const active = isActive(item.href, children);
                  return (
                    <li key={item.label} className="relative" onMouseEnter={() => children && enter(item.label)} onMouseLeave={() => children && leave()}>
                      <Link
                        href={item.href}
                        className={`group relative flex items-center gap-1 rounded-full px-2.5 py-2 text-[0.88rem] font-medium whitespace-nowrap transition-colors 2xl:px-3 2xl:text-[0.9rem] ${
                          active ? "text-forest" : "text-ink/80 hover:text-ink"
                        }`}
                        aria-expanded={children ? open === item.label : undefined}
                        onFocus={() => children && enter(item.label)}
                      >
                        {item.label}
                        {children && <Icon name="chevronDown" className={`size-3.5 transition-transform duration-300 ${open === item.label ? "rotate-180" : ""}`} strokeWidth={2} />}
                        <span
                          className={`absolute inset-x-3 -bottom-0.5 h-[2px] origin-left rounded-full bg-chili transition-transform duration-500 ease-[var(--ease-out-expo)] ${active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`}
                        />
                      </Link>

                      <AnimatePresence>
                        {children && open === item.label && (
                          <m.div
                            initial={{ opacity: 0, y: 10, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.98, transition: { duration: 0.15 } }}
                            transition={{ duration: 0.35, ease: EASE }}
                            className="absolute top-full left-1/2 w-[25rem] -translate-x-1/2 pt-3"
                            onMouseEnter={() => enter(item.label)}
                            onMouseLeave={leave}
                          >
                            <div className="overflow-hidden rounded-3xl bg-white p-2 shadow-[0_30px_80px_-20px_rgb(15_59_38/0.35),0_0_0_1px_rgb(28_26_21/0.06)]">
                              {children.map((c, i) => (
                                <m.div key={c.href} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i, duration: 0.3 }}>
                                  <Link
                                    href={c.href}
                                    onBlur={(e) => !e.currentTarget.closest("li")?.contains(e.relatedTarget as Node) && setOpen(null)}
                                    className={`group/item flex items-start gap-3 rounded-2xl p-3.5 transition-colors hover:bg-cream ${pathname === c.href ? "bg-cream" : ""}`}
                                  >
                                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sand transition-colors group-hover/item:bg-chili" />
                                    <span>
                                      <span className="block text-[0.95rem] font-semibold text-ink">{c.label}</span>
                                      <span className="mt-0.5 block text-[0.82rem] leading-snug text-muted">{c.blurb}</span>
                                    </span>
                                  </Link>
                                </m.div>
                              ))}
                            </div>
                          </m.div>
                        )}
                      </AnimatePresence>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="flex items-center gap-2">
              <LanguageSwitcher tone="light" />
              {/* The two red / green header buttons from the original site, kept on purpose. */}
              <Link
                href="/storefinder"
                className="hidden items-center gap-2 btn-3d btn-chili rounded-full bg-chili px-4 py-2.5 text-[0.82rem] font-semibold tracking-wide text-white uppercase hover:bg-chili-deep sm:inline-flex"
              >
                <Icon name="pin" className="size-4 xl:max-2xl:hidden" strokeWidth={2} /> {t.common.locations}
              </Link>
              <Link
                href="/flyers"
                className="hidden items-center gap-2 btn-3d btn-leaf rounded-full bg-leaf px-4 py-2.5 text-[0.82rem] font-semibold tracking-wide text-white uppercase hover:bg-forest sm:inline-flex"
              >
                <Icon name="flyer" className="size-4 xl:max-2xl:hidden" strokeWidth={2} /> {t.common.specials}
              </Link>
              <button
                ref={toggleRef}
                data-nav-toggle
                type="button"
                className={`relative grid size-11 place-items-center rounded-full bg-forest text-cream transition-colors xl:hidden`}
                aria-label={mobile ? t.header.closeMenu : t.header.openMenu}
                aria-expanded={mobile}
                aria-controls="mobile-menu"
                onClick={() => setMobile((v) => !v)}
              >
                <Icon name={mobile ? "close" : "menu"} className="size-5" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobile && (
          <m.div
            ref={menuRef}
            id="mobile-menu"
            role="dialog"
            /* Deliberately not aria-modal: the header stays visible and usable above the
               menu, and the button that closes it lives there. Claiming modality would hide
               that button from a screen reader. The page behind is made `inert` instead,
               which is what actually needs to go away. */
            aria-label={t.header.mobileNav}
            className="grain fixed inset-0 z-40 flex flex-col overflow-y-auto bg-forest pt-24 text-cream xl:hidden"
            initial={{ clipPath: wipe("0%"), opacity: still ? 0 : 1 }}
            animate={{ clipPath: wipe("150%"), opacity: 1 }}
            exit={{ clipPath: wipe("0%"), opacity: still ? 0 : 1, transition: { duration: still ? 0.15 : 0.5, ease: [0.76, 0, 0.24, 1] } }}
            transition={{ duration: still ? 0.15 : 0.8, ease: [0.76, 0, 0.24, 1] }}
          >
            <nav aria-label={t.header.mobileNav} className="container-x relative z-10 flex-1 pb-10">
              <ul className="divide-y divide-cream/10 border-y border-cream/10">
                {items.map((item, i) => (
                  <m.li key={item.label} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.05, duration: 0.6, ease: EASE }}>
                    <Link href={item.href} className="flex items-baseline justify-between py-4 font-display text-[2rem] leading-none">
                      {item.label}
                      <span className="font-sans text-xs tracking-widest text-cream/70">0{i + 1}</span>
                    </Link>
                    {item.children && (
                      <ul className="-mt-1 flex flex-wrap gap-2 pb-4">
                        {item.children.slice(1).map((c) => (
                          <li key={c.href}>
                            <Link href={c.href} className="inline-block rounded-full bg-cream/10 px-3.5 py-1.5 text-sm text-cream/85">
                              {c.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </m.li>
                ))}
              </ul>
              <m.div className="mt-8 grid grid-cols-2 gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
                <Link href="/storefinder" className="flex items-center justify-center btn-3d btn-chili gap-2 rounded-full bg-chili py-3.5 text-sm font-semibold uppercase">
                  <Icon name="pin" className="size-4" /> {t.common.locations}
                </Link>
                <Link href="/flyers" className="flex items-center justify-center btn-3d btn-turmeric gap-2 rounded-full bg-turmeric py-3.5 text-sm font-semibold text-forest uppercase">
                  <Icon name="flyer" className="size-4" /> {t.common.specials}
                </Link>
                <LanguageSwitcher variant="menu" className="col-span-2" />
                <a href={telHref(phone)} className="col-span-2 mt-2 text-center text-sm text-cream/80">
                  {t.header.headOfficePhone(phone)}
                </a>
              </m.div>
            </nav>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
