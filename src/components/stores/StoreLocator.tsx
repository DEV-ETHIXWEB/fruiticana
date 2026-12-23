"use client";

import { prefersStill } from "@/lib/a11y";
import { useI18n } from "@/i18n/I18nProvider";
import { telHref } from "@/lib/site";
import { AnimatePresence, m } from "motion/react";
import Link from "@/i18n/Link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Map as MLMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { foldAttribution, loadMapLibre, MAP_STYLE } from "@/lib/map/load";
import { Icon } from "@/components/ui/Icon";
import type { Store } from "@/lib/content/types";
import { distanceKm, formatKm, POSTAL_FULL_RE } from "@/lib/geo";
import { formatHours } from "@/lib/hours";
import { OpenBadge } from "./NearestStore";


type Origin = { lat: number; lng: number; label: string } | null;

const directions = (s: Store) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`Fruiticana ${s.street}, ${s.locality}, ${s.province}`)}`;

export function StoreLocator({ stores }: { stores: Store[] }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<string>("All");
  const [origin, setOrigin] = useState<Origin>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  // MapLibre is heavy: phones load it only when the Map tab is opened, desktops once the browser is idle.
  const [mapWanted, setMapWanted] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const showMap = useCallback(() => {
    setMapWanted(true);
    setView("map");
  }, []);

  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const listRefs = useRef(new Map<string, HTMLLIElement>());

  const cities = useMemo(() => ["All", ...[...new Set(stores.map((s) => s.city))].sort()], [stores]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    // A full postal code drives distance sorting instead of text matching. A bare area code
    // ("V3W") cannot be placed on the map, so it stays a text search and matches the stores
    // whose own postal codes start with it.
    const textFilter = q && !POSTAL_FULL_RE.test(q) ? q : "";
    const list = stores.filter(
      (s) =>
        (city === "All" || s.city === city) &&
        (!textFilter || [s.name, s.street, s.locality, s.city, s.postalCode ?? "", s.province].join(" ").toLowerCase().includes(textFilter)),
    );
    const withKm = list.map((s) => ({ s, km: origin ? distanceKm(origin, s) : null }));
    if (origin) withKm.sort((a, b) => a.km! - b.km!);
    else withKm.sort((a, b) => Number(Boolean(a.s.isHeadOffice)) - Number(Boolean(b.s.isHeadOffice)));
    return withKm;
  }, [stores, query, city, origin]);
  // the head office is listed (and pinned) but is not a store, so it is left out of the counts
  const storeResults = results.filter((r) => !r.s.isHeadOffice).length;

  /* ------------------------------ map ------------------------------ */
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1200));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => setMapWanted(true));
    return () => cancelIdle(id);
  }, []);

  useEffect(() => {
    if (!mapWanted) return;
    let cancelled = false;
    const pins = markers.current;
    (async () => {
      const ml = await loadMapLibre();
      if (cancelled || !mapEl.current) return;
      const m = new ml.Map({
        locale: { "NavigationControl.ZoomIn": t.stores.mapZoomIn, "NavigationControl.ZoomOut": t.stores.mapZoomOut, "AttributionControl.ToggleAttribution": t.stores.mapAttribution },
        container: mapEl.current,
        style: MAP_STYLE,
        center: [-122.85, 49.15],
        zoom: 9.4,
        attributionControl: { compact: true },
        cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
      });
      m.addControl(new ml.NavigationControl({ showCompass: false }), "bottom-right");
      m.once("load", () => mapEl.current && foldAttribution(mapEl.current));
      map.current = m;

      for (const s of stores) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "fr-pin";
        el.setAttribute("aria-label", `Fruiticana ${s.name}`);
        el.innerHTML = `<span class="fr-pin-dot${s.isHeadOffice ? " is-office" : ""}"><img src="/brand/mark.svg" alt="" /></span>`;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelected(s.slug);
        });
        const marker = new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([s.lng, s.lat]).addTo(m);
        pins.set(s.slug, marker);
      }
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      pins.clear();
      setMapReady(false);
    };
  }, [stores, mapWanted, t]);

  // Reflect filters on the map: hide filtered-out pins and frame the rest.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const visible = new Set(results.map((r) => r.s.slug));
    markers.current.forEach((mk, slug) => {
      mk.getElement().style.display = visible.has(slug) ? "" : "none";
    });
    if (!results.length || selected) return;
    let gone = false;
    loadMapLibre().then((ml) => {
      // the map can be torn down (filter change, unmount) before this resolves
      if (gone || map.current !== m) return;
      const b = new ml.LngLatBounds();
      results.slice(0, origin ? 5 : results.length).forEach(({ s }) => b.extend([s.lng, s.lat]));
      if (origin) b.extend([origin.lng, origin.lat]);
      m.fitBounds(b, { padding: 70, maxZoom: 13, duration: 900 });
    });
    return () => {
      gone = true;
    };
  }, [results, origin, selected, mapReady]);

  // Selection: fly to pin, highlight it, scroll its card into view.
  useEffect(() => {
    markers.current.forEach((mk, slug) => mk.getElement().classList.toggle("is-active", slug === selected));
    if (!selected) return;
    const s = stores.find((x) => x.slug === selected);
    if (s && map.current) map.current.flyTo({ center: [s.lng, s.lat], zoom: 13.5, duration: 1100, essential: true });
    listRefs.current.get(selected)?.scrollIntoView({ block: "nearest", behavior: prefersStill() ? "instant" : "smooth" });
  }, [selected, stores, mapReady]);

  // The map lives in a hidden panel on mobile until "Map" is tapped; re-measure when it appears.
  useEffect(() => {
    const t = setTimeout(() => map.current?.resize(), 30);
    return () => clearTimeout(t);
  }, [view]);

  // "You are here" marker. MapLibre arrives a tick later, so the cleanup can run before the
  // marker exists: `gone` makes that tick drop it instead of leaving a pin from the previous
  // search behind (tap "Near me", then search a postal code, and both would show).
  useEffect(() => {
    if (!origin || !map.current) return;
    let gone = false;
    let mk: Marker | undefined;
    loadMapLibre().then((ml) => {
      if (gone || !map.current) return;
      const el = document.createElement("div");
      el.className = "fr-me";
      mk = new ml.Marker({ element: el }).setLngLat([origin.lng, origin.lat]).addTo(map.current);
    });
    return () => {
      gone = true;
      mk?.remove();
    };
  }, [origin, mapReady]);

  /* --------------------------- actions ----------------------------- */
  const locate = useCallback(() => {
    if (!("geolocation" in navigator)) return setNotice(t.stores.geoUnavailable);
    setBusy(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setOrigin({ lat: coords.latitude, lng: coords.longitude, label: t.stores.yourLocation });
        setSelected(null);
        setCity("All");
        setBusy(false);
      },
      () => {
        setBusy(false);
        setNotice(t.stores.geoFailed);
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }, [t]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!POSTAL_FULL_RE.test(q)) return;
    setBusy(true);
    setNotice(null);
    try {
      const r = await fetch(`/api/geocode?postal=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error(String(r.status));
      const data = (await r.json()) as { lat: number; lng: number; label: string };
      setOrigin(data);
      setSelected(null);
      setCity("All");
    } catch {
      setNotice(t.stores.postalNotFound);
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setOrigin(null);
    setQuery("");
    setSelected(null);
    setNotice(null);
  };

  /* ----------------------------- UI -------------------------------- */
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-ink/[0.07] shadow-[0_40px_100px_-50px_rgb(15_59_38/0.5)]">
      <div className="border-b border-ink/[0.07] p-4 sm:p-5">
        <form onSubmit={submit} className="flex flex-col gap-3 md:flex-row" role="search">
          <label htmlFor="store-q" className="sr-only">
            {t.stores.searchLabel}
          </label>
          <div className="flex flex-1 items-center gap-3 rounded-full bg-cream px-5 ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-leaf">
            <Icon name="search" className="size-5 shrink-0 text-muted" />
            <input
              id="store-q"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(null);
              }}
              placeholder={t.stores.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent py-3.5 text-[0.95rem] outline-none placeholder:text-muted"
              autoComplete="postal-code"
            />
            {(query || origin) && (
              <button type="button" onClick={clear} className="text-sm font-medium text-muted hover:text-ink">
                {t.stores.clear}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            {POSTAL_FULL_RE.test(query.trim()) && (
              <button type="submit" disabled={busy} className="btn-3d btn-chili rounded-full bg-chili px-5 py-3 text-sm font-semibold text-white hover:bg-chili-deep">
                {t.stores.findNearby}
              </button>
            )}
            <button type="button" onClick={locate} disabled={busy} className="inline-flex flex-1 items-center justify-center btn-3d btn-forest gap-2 rounded-full bg-forest px-5 py-3 text-sm font-semibold text-cream hover:bg-forest-deep md:flex-none">
              {busy ? <span className="size-4 animate-spin rounded-full border-2 border-cream/30 border-t-cream" /> : <Icon name="locate" className="size-4" strokeWidth={2} />}
              {t.stores.nearMe}
            </button>
          </div>
        </form>
        <div className="scrollbar-none -mx-4 mt-2 -mb-3 flex gap-2 overflow-x-auto px-4 pt-2 pb-3 sm:-mx-5 sm:px-5" role="group" aria-label={t.stores.filterByCity}>
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCity(c);
                setSelected(null);
              }}
              aria-pressed={city === c}
              className={`shrink-0 rounded-full px-4 py-2 text-[0.82rem] font-medium transition-colors ${city === c ? "btn-3d btn-leaf bg-leaf text-white" : "bg-cream text-ink/75 hover:text-ink"}`}
            >
              {c === "All" ? t.stores.all : c}
              {c !== "All" && <span className={`ml-1.5 ${city === c ? "text-white/90" : "text-muted"}`}>{stores.filter((s) => s.city === c && !s.isHeadOffice).length}</span>}
            </button>
          ))}
        </div>
        <AnimatePresence>
          {(notice || origin) && (
            <m.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 px-1 text-sm text-ink-soft" aria-live="polite">
              {notice ?? t.stores.sortedFrom(origin!.label)}
            </m.p>
          )}
        </AnimatePresence>
      </div>

      {/* mobile view switch */}
      <div className="grid grid-cols-2 border-b border-ink/[0.07] lg:hidden">
        {(["list", "map"] as const).map((v) => (
          <button key={v} type="button" onClick={() => (v === "map" ? showMap() : setView(v))} aria-pressed={view === v} className={`py-3 text-sm font-semibold capitalize ${view === v ? "bg-cream text-forest" : "text-muted"}`}>
            {v === "list" ? t.stores.listTab(storeResults) : t.stores.mapTab}
          </button>
        ))}
      </div>

      <div className="grid lg:h-[clamp(26rem,calc(100svh-24rem),44rem)] lg:grid-cols-[26rem_1fr]">
        {/* relative: the rows carry sr-only labels, which are position:absolute. Without a
            positioned ancestor here their containing block is the page, so they escape this
            list's scrolling box and stretch the document far below the footer. */}
        <ul className={`relative overflow-y-auto overscroll-contain lg:block ${view === "list" ? "block max-h-[70vh] lg:max-h-none" : "hidden"}`} aria-label={t.stores.storeCount(storeResults)}>
          {results.length === 0 && <li className="p-8 text-center text-ink-soft">{t.stores.noResults(query)}</li>}
          {results.map(({ s, km }) => (
            <li
              key={s.slug}
              ref={(el) => {
                if (el) listRefs.current.set(s.slug, el);
                else listRefs.current.delete(s.slug);
              }}
              className={`border-b border-ink/[0.06] transition-colors ${selected === s.slug ? "bg-turmeric/25" : "hover:bg-cream/70"}`}
              onMouseEnter={() => markers.current.get(s.slug)?.getElement().classList.add("is-hover")}
              onMouseLeave={() => markers.current.get(s.slug)?.getElement().classList.remove("is-hover")}
            >
              <div className="flex gap-4 p-5">
                <button
                  type="button"
                  onClick={() => {
                    setSelected(s.slug);
                    showMap();
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-display text-xl leading-tight text-ink">{s.isHeadOffice ? t.common.headOffice : s.name}</span>
                    {km != null && <span className="shrink-0 text-xs font-semibold text-leaf">{formatKm(km)}</span>}
                  </span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {s.street}, {s.locality}, {s.province} {s.postalCode}
                  </span>
                  <OpenBadge store={s} className="text-ink-soft" />
                  <span className="sr-only">{t.stores.showOnMap}</span>
                </button>
              </div>
              <div className="-mt-2 flex flex-wrap gap-x-5 gap-y-2 px-5 pb-5 text-[0.82rem] font-semibold">
                <a href={telHref(s.phone)} className="inline-flex items-center gap-1.5 text-forest hover:text-leaf">
                  <Icon name="phone" className="size-3.5" /> {s.phone}
                </a>
                <a href={directions(s)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-forest hover:text-leaf">
                  <Icon name="directions" className="size-3.5" /> {t.stores.directions}
                </a>
                <Link href={`/storefinder/${s.slug}`} className="inline-flex items-center gap-1.5 text-chili-deep hover:text-chili">
                  {t.stores.storeDetails} <Icon name="chevron" className="size-3.5" strokeWidth={2} />
                </Link>
                <span className="inline-flex items-center gap-1.5 font-normal text-muted">
                  <Icon name="clock" className="size-3.5" /> {formatHours(s, lang)}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <div className={`relative min-h-[60vh] bg-paper lg:block lg:min-h-0 ${view === "map" ? "block" : "hidden"}`}>
          {/* MapLibre forces position:relative on its container, so size it from an absolute wrapper */}
          <div className="absolute inset-0">
            <div ref={mapEl} className="h-full w-full" aria-label={t.stores.mapLabel} role="region" />
          </div>
        </div>
      </div>
    </div>
  );
}
