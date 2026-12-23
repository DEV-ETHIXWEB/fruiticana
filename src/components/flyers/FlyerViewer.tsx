"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { AnimatePresence, m } from "motion/react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Flyer, FlyerRegion } from "@/lib/content/types";
import { readStored, writeStored } from "@/lib/storage";

const STORAGE_KEY = "fruiticana:flyer-region";

/**
 * Weekly flyer, shown as large as the page allows: the full content width, read top to bottom
 * like the printed page. The region tabs and the Full screen / Save buttons ride along in a
 * sticky bar while the shopper scrolls through it. Full screen opens FlyerReader.
 */
export function FlyerViewer({ flyers }: { flyers: Flyer[] }) {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const valid = (r: string | null): r is FlyerRegion => Boolean(r) && flyers.some((f) => f.region === r);
  const fromUrl = params.get("region");
  // Last region the shopper picked, read without a hydration mismatch (and without
  // assuming storage is available: see lib/storage).
  const saved = useSyncExternalStore(
    () => () => {},
    () => readStored(STORAGE_KEY),
    () => null,
  );
  const [picked, setPicked] = useState<FlyerRegion | null>(null);
  const region: FlyerRegion = picked ?? (valid(fromUrl) ? fromUrl : valid(saved) ? saved : flyers[0].region);
  const [reading, setReading] = useState(false);

  const choose = (r: FlyerRegion) => {
    setPicked(r);
    writeStored(STORAGE_KEY, r);
    router.replace(`${pathname}?region=${r}`, { scroll: false });
  };

  const flyer = flyers.find((f) => f.region === region) ?? flyers[0];
  const dFmt = new Intl.DateTimeFormat(lang === "pa" ? "pa-IN" : "en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
  const from = flyer.validFrom && dFmt.format(new Date(flyer.validFrom));
  const to = flyer.validTo && dFmt.format(new Date(flyer.validTo));
  const validity = from && to ? (lang === "pa" ? `${from} ਤੋਂ ${to} ਤੱਕ` : `${from} - ${to}`) : null;

  return (
    <div className="min-w-0">
      {/* Sticky toolbar (tablets and up): sits just under the condensed header while the flyer scrolls
          by. On phones it stays in place so the flyer gets the whole screen; tapping it opens full screen. */}
      <div className="z-20 border-b sm:sticky sm:top-[4.25rem] border-ink/[0.07] bg-cream/97 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-center gap-4">
            {flyers.length > 1 && (
              <div role="tablist" aria-label={t.flyers.chooseRegion} className="scrollbar-none -my-2 flex min-w-0 gap-2 overflow-x-auto py-2">
                {flyers.map((f) => {
                  const active = f.region === region;
                  return (
                    <button
                      key={f.region}
                      role="tab"
                      id={`tab-${f.region}`}
                      aria-selected={active}
                      aria-controls="flyer-panel"
                      onClick={() => choose(f.region)}
                      data-track="Flyer region"
                      data-track-region={f.region}
                      className={`relative shrink-0 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${active ? "text-white" : "btn-glass text-ink/75 hover:text-ink"}`}
                    >
                      {active && <m.span layoutId="flyer-tab" className="btn-3d btn-leaf absolute inset-0 rounded-full bg-leaf" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                      <span className="relative">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-xl leading-tight text-forest sm:text-2xl">{t.flyers.flyerOf(flyer.label)}</p>
              <p className="text-sm text-muted">{validity ?? t.stores.thisWeeksSpecials}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReading(true)}
              data-track="Flyer zoom"
              data-track-region={flyer.region}
              className="inline-flex items-center gap-2 btn-3d btn-forest rounded-full bg-forest px-5 py-3 text-sm font-semibold text-cream hover:bg-forest-deep"
            >
              <Icon name="expand" className="size-4" strokeWidth={2} /> {t.flyers.fullScreen}
            </button>
            <a href={flyer.image.src} download data-track="Flyer save" data-track-region={flyer.region} className="inline-flex items-center gap-2 btn-glass rounded-full px-5 py-3 text-sm font-semibold text-forest">
              <Icon name="download" className="size-4" /> {t.flyers.save}
            </a>
          </div>
        </div>
      </div>

      <div id="flyer-panel" role={flyers.length > 1 ? "tabpanel" : undefined} aria-labelledby={flyers.length > 1 ? `tab-${region}` : undefined} className="mt-6 lg:mt-8">
        {/* initial={false}: the first flyer is the page's LCP, so it renders visible immediately; region switches still animate */}
        <AnimatePresence mode="wait" initial={false}>
          <m.button
            key={flyer.region}
            type="button"
            onClick={() => setReading(true)}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="group relative mx-auto block w-full max-w-[82rem] cursor-zoom-in overflow-hidden rounded-[var(--radius-card)] bg-white p-1.5 shadow-[0_40px_90px_-40px_rgb(0_68_31/0.45)] ring-1 ring-ink/[0.06] sm:p-2.5"
            aria-label={t.flyers.openFull(flyer.label)}
          >
            <Image
              src={flyer.image.src}
              alt={flyer.image.alt}
              width={flyer.image.width}
              height={flyer.image.height}
              preload
              sizes="(min-width: 1408px) 1312px, (min-width: 1024px) calc(100vw - 6rem), 100vw"
              quality={90}
              className="h-auto w-full rounded-[1.25rem]"
            />
            <span className="pointer-events-none absolute right-5 bottom-5 inline-flex items-center gap-2 rounded-full bg-forest/90 px-4 py-2.5 text-sm font-semibold text-cream backdrop-blur transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
              <Icon name="expand" className="size-4" strokeWidth={2} /> {t.flyers.fullScreen}
            </span>
          </m.button>
        </AnimatePresence>
      </div>

      <AnimatePresence>{reading && <FlyerReader flyer={flyer} validity={validity} onClose={() => setReading(false)} />}</AnimatePresence>
    </div>
  );
}

const PAD = 16; // space around the page inside the reader
const MAX_FIT = 1600; // "fit to width" never stretches the page wider than this

/**
 * Full-screen flyer reader. Opens at "fit to width" so the whole page is readable and the shopper
 * simply scrolls down it like a printed page; "Whole page" shows all of it at once. Zoom with the
 * buttons, + / - / 0, Ctrl or Cmd + scroll (trackpad pinch), or a double click, always around the
 * point being looked at; drag with the mouse to move around. Keyboard: arrows and Page Up / Down
 * scroll, Esc closes, focus stays inside and returns to the opener.
 */
function FlyerReader({ flyer, validity, onClose }: { flyer: Flyer; validity: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ fx: number; fy: number; ax: number; ay: number } | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1); // 1 = fit to width
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const pointerType = useRef("mouse");
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const ratio = flyer.image.height / flyer.image.width;
  const fitW = Math.max(1, Math.min(box.w - PAD * 2, MAX_FIT));
  const pageZoom = Math.min(1, Math.max(0.1, (box.h - PAD * 2) / ratio / fitW)); // whole page on screen
  // up to 3x "fit to width", and on small screens at least twice the flyer's real size
  const maxZoom = Math.max(3, (flyer.image.width * 2) / fitW);
  const width = Math.round(fitW * zoom);
  const isWhole = zoom <= pageZoom + 0.001;

  // Measure the reading area (and re-measure on resize / rotation).
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Zoom to `next`, keeping the point under (cx, cy) (screen coords; default: centre) in place. */
  const zoomTo = useCallback(
    (next: number, cx?: number, cy?: number) => {
      const el = scrollerRef.current;
      const v = Math.min(maxZoom, Math.max(pageZoom, next));
      if (!el) return setZoom(v);
      const r = el.getBoundingClientRect();
      const ax = cx === undefined ? el.clientWidth / 2 : cx - r.left;
      const ay = cy === undefined ? el.clientHeight / 2 : cy - r.top;
      anchor.current = { fx: (el.scrollLeft + ax) / el.scrollWidth, fy: (el.scrollTop + ay) / el.scrollHeight, ax, ay };
      setZoom(v);
    },
    [pageZoom, maxZoom],
  );

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    const a = anchor.current;
    if (!el || !a) return;
    anchor.current = null;
    el.scrollLeft = a.fx * el.scrollWidth - a.ax;
    el.scrollTop = a.fy * el.scrollHeight - a.ay;
  }, [width]);

  // Ctrl / Cmd + wheel (and trackpad pinch, which arrives as ctrl + wheel) zooms; plain wheel scrolls.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomTo(zoom * Math.exp(-e.deltaY * 0.004), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom, zoomTo]);

  // Two-finger pinch on touch screens zooms the flyer itself (not the whole page) around the fingers.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let start: { dist: number; zoom: number } | null = null; // kept across re-renders: this effect only re-runs when the screen size changes
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) start = { dist: dist(e), zoom: zoomRef.current };
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      zoomTo(start.zoom * (dist(e) / start.dist), cx, cy);
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) start = null;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [zoomTo]);

  // Open: lock the page, focus the page so arrows / Page Down scroll it. Close: give focus back.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    scrollerRef.current?.focus({ preventScroll: true });
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      opener?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") zoomTo(zoom * 1.25);
      else if (e.key === "-" || e.key === "_") zoomTo(zoom / 1.25);
      else if (e.key === "0") zoomTo(1);
      else if (e.key === "Tab") {
        // Keep focus inside the dialog. A disabled control can never hold focus, so it must
        // not count as the first or last stop: "Zoom out" is disabled whenever the whole page
        // already fits, and counting it let shift+Tab walk straight out of the reader.
        const items = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex='0']");
        if (!items?.length) return;
        // Every step is made here, not just the wrap at the ends: Safari skips buttons when
        // tabbing by default, which would drop focus onto the page behind.
        e.preventDefault();
        const at = [...items].indexOf(document.activeElement as HTMLElement);
        const next = at < 0 ? (e.shiftKey ? items.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
        items[next].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, zoom, zoomTo]);

  const btn = "grid size-11 shrink-0 place-items-center rounded-full bg-cream/10 text-cream transition-colors hover:bg-cream/20 disabled:opacity-40 disabled:hover:bg-cream/10";

  return (
    <m.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.flyers.flyerOf(flyer.label)}
      className="fixed inset-0 z-[60] flex flex-col bg-forest-deep/[0.97] backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-cream/10 px-3 py-2.5 sm:px-5">
        <div className="hidden min-w-0 sm:block">
          <p className="truncate font-display text-xl leading-tight text-cream">{t.flyers.flyerOf(flyer.label)}</p>
          <p className="text-[0.8rem] text-cream/80">{validity ?? t.stores.thisWeeksSpecials}</p>
        </div>
        <p className="hidden min-w-0 flex-1 text-center text-[0.8rem] text-cream/80 [@media(pointer:fine)]:xl:block">{t.flyers.hint}</p>
        <div className="flex flex-1 items-center justify-between gap-1.5 sm:flex-none sm:justify-end sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button type="button" onClick={() => zoomTo(zoom / 1.25)} disabled={isWhole} className={btn} aria-label={t.flyers.zoomOut}>
              <Icon name="zoomOut" />
            </button>
            <span className="hidden w-14 text-center text-sm text-cream/85 tabular-nums md:inline" aria-live="polite" aria-label={t.flyers.zoomLevel(Math.round(zoom * 100))}>
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" onClick={() => zoomTo(zoom * 1.25)} disabled={zoom >= maxZoom - 0.001} className={btn} aria-label={t.flyers.zoomIn}>
              <Icon name="zoomIn" />
            </button>
            {/* On phones "fit to width" already shows the whole page, so there is nothing to toggle */}
            {pageZoom < 0.999 && (
            <button
              type="button"
              onClick={() => zoomTo(isWhole || zoom > 1.001 ? 1 : pageZoom)}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-cream/10 px-3.5 text-sm font-semibold text-cream transition-colors hover:bg-cream/20 sm:px-4"
            >
              <Icon name={isWhole || zoom > 1.001 ? "fitWidth" : "fitPage"} className="size-5" />
              <span className="max-[420px]:sr-only">{isWhole || zoom > 1.001 ? t.flyers.fitWidth : t.flyers.wholePage}</span>
            </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <a href={flyer.image.src} download data-track="Flyer save" data-track-region={flyer.region} className={btn} aria-label={t.flyers.save}>
              <Icon name="download" />
            </a>
            <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full bg-cream text-forest" aria-label={t.flyers.close}>
              <Icon name="close" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollerRef}
        tabIndex={0}
        aria-label={flyer.image.alt}
        className={`relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-turmeric focus-visible:ring-inset ${width > box.w ? "cursor-grab active:cursor-grabbing" : ""}`}
        onDoubleClick={(e) => pointerType.current !== "touch" && zoomTo(zoom > 1.4 ? 1 : 2, e.clientX, e.clientY)}
        onPointerDown={(e) => {
          pointerType.current = e.pointerType;
          if (e.pointerType === "touch" && e.isPrimary) {
            // double tap (handled here so it works the same on every phone browser)
            const now = e.timeStamp;
            const last = lastTap.current;
            if (last && now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
              lastTap.current = null;
              zoomTo(zoom > 1.4 ? 1 : 2.5, e.clientX, e.clientY);
            } else lastTap.current = { t: now, x: e.clientX, y: e.clientY };
            return;
          }
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          const el = e.currentTarget;
          drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const el = e.currentTarget;
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) {
            d.moved = true;
            el.setPointerCapture(e.pointerId);
          }
          if (d.moved) {
            el.scrollLeft = d.left - (e.clientX - d.x);
            el.scrollTop = d.top - (e.clientY - d.y);
          }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className="flex min-h-full w-max min-w-full" style={{ padding: PAD }}>
          {box.w > 0 && (
            <Image
              src={flyer.image.src}
              alt=""
              width={flyer.image.width}
              height={flyer.image.height}
              unoptimized
              draggable={false}
              className="m-auto block h-auto max-w-none rounded-lg bg-white shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] select-none"
              style={{ width }}
            />
          )}
        </div>
      </div>
      {zoom <= 1.001 && (
        <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-forest-deep/90 px-4 py-2 text-xs whitespace-nowrap text-cream backdrop-blur [@media(pointer:fine)]:hidden">
          {t.flyers.hintTouch}
        </p>
      )}
    </m.div>
  );
}
