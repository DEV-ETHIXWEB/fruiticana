import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { Reveal, SplitHeading } from "@/components/motion/primitives";
import { PageHero } from "@/components/page/PageHero";
import { StoreLocator } from "@/components/stores/StoreLocator";
import { JsonLd } from "@/components/ui/JsonLd";
import { DepthCard } from "@/components/ui/DepthCard";
import { formatHours } from "@/lib/hours";
import { getRetailStores, getSettings, getStores } from "@/lib/content";
import { getLocale, getT } from "@/i18n/server";
import { pageMetadata, storeListLd } from "@/lib/seo";
import { citySlug, telHref } from "@/lib/site";
import { cityPath } from "@/lib/cities";

const PATH = "/storefinder";
export async function generateMetadata(): Promise<Metadata> {
  const [t, lang] = await Promise.all([getT(), getLocale()]);
  return pageMetadata({ title: t.stores.finderMetaTitle, description: t.stores.finderMetaDescription, path: PATH, absoluteTitle: true, lang });
}

export default async function StoreFinderPage() {
  const [t, lang] = await Promise.all([getT(), getLocale()]);
  const [stores, retail, settings] = await Promise.all([getStores(), getRetailStores(), getSettings()]);
  const office = stores.find((s) => s.isHeadOffice);
  const officeHours = t.contact.officeHours(formatHours(office ?? { opens: "09:00", closes: "17:00" }, lang));
  // Busiest city first, as in the city cards above. A city with more than a handful of stores
  // (Surrey has fourteen) gets a band of its own across the full width, and the rest sit in a
  // grid under it: one tall column beside nine short ones would leave the page full of holes.
  const byCity = Object.entries(
    retail.reduce<Record<string, typeof retail>>((acc, s) => {
      (acc[s.locality] ||= []).push(s);
      return acc;
    }, {}),
  ).sort(([a, la], [b, lb]) => lb.length - la.length || a.localeCompare(b));
  const bigCities = byCity.filter(([, list]) => list.length > 6);
  const smallCities = byCity.filter(([, list]) => list.length <= 6);
  // Store count per city, grouped by province, busiest city first (client request: "the number of
  // stores in each city"). Built from the store list, so a new city (e.g. Langley) appears the
  // moment its first store is added in the Studio.
  const provinces = (["BC", "AB"] as const)
    .map((p) => {
      const list = retail.filter((s) => s.province === p);
      const cities = Object.entries(list.reduce<Record<string, number>>((acc, s) => ((acc[s.locality] = (acc[s.locality] ?? 0) + 1), acc), {})).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      );
      return { province: p, total: list.length, cities };
    })
    .filter((p) => p.total > 0);

  /**
   * One store in the directory: a depth card naming its city, the store, its street and
   * hours, always in that order. The first card of each city carries that city's anchor.
   */
  const cardCell = "flex scroll-mt-28 *:w-full";
  const storeCard = (s: (typeof retail)[number], anchor: boolean) => {
    const city = t.places[s.locality as keyof typeof t.places] ?? s.locality;
    return (
      <li key={s.slug} id={anchor ? citySlug(s.locality) : undefined} className={cardCell}>
        <DepthCard
          href={`/storefinder/${s.slug}`}
          className="group/store flex h-full min-h-[11.25rem] flex-col rounded-[1.25rem] lg:min-h-[12.375rem] bg-white p-5 shadow-[0_1px_2px_rgb(28_26_21/0.04),0_12px_32px_-22px_rgb(15_59_38/0.35)] ring-1 ring-ink/[0.06] hover:shadow-[0_2px_4px_rgb(28_26_21/0.04),0_28px_50px_-26px_rgb(15_59_38/0.45)] sm:p-6"
        >
          <span className="depth-lift flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="mb-1.5 block text-[0.68rem] font-semibold tracking-[0.18em] text-leaf uppercase">{city}</span>
              <span className="block font-display text-[1.2rem] leading-[1.2] text-forest">{s.name}</span>
            </span>
            <span className="depth-lift-more grid size-8 shrink-0 place-items-center rounded-full bg-paper text-forest transition-colors duration-300 group-hover/store:bg-forest group-hover/store:text-cream">
              <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 17 17 7M9 7h8v8" />
              </svg>
            </span>
          </span>
          <span className="depth-lift mt-1.5 mb-4 block text-sm text-muted">{s.street}</span>
          <span className="depth-lift mt-auto flex items-center gap-2 border-t border-ink/[0.07] pt-3.5 text-[0.8rem] text-ink-soft">
            <svg aria-hidden viewBox="0 0 24 24" className="size-3.5 text-leaf" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {formatHours(s, lang)}
          </span>
        </DepthCard>
      </li>
    );
  };

  /** A group heading: the city (linked to its page) or "more cities", with its store count. */
  const groupHeading = (label: string, count: number, href?: string, aria?: string) => {
    const inner = (
      <>
        <span className="font-display text-2xl leading-tight text-ink transition-colors duration-300 group-hover/city:text-leaf">{label}</span>
        <span className="text-[0.7rem] font-semibold tracking-[0.18em] text-muted uppercase tabular-nums">{t.flyers.stores(count)}</span>
      </>
    );
    const cls = "group/city flex items-baseline justify-between gap-3 border-b border-ink/15 pb-2.5 transition-colors duration-300";
    return (
      <h3 className="mb-5">
        {href ? (
          <Link href={href} aria-label={aria} className={`${cls} hover:border-leaf`}>
            {inner}
          </Link>
        ) : (
          <span className={cls}>{inner}</span>
        )}
      </h3>
    );
  };
  // Every card is the same size: a 1 / 2 / 3 / 4 column grid, cards aligned left. The cells a
  // short last row leaves empty are not wasted: a help tile fills exactly that space.
  const cardGrid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-5";
  /**
   * How many columns the filler tile spans at 1 / 2 / 3 / 4 columns: the cells left in the last
   * row, or the whole row when the cards come out even. Set as custom properties (.dir-fill).
   */
  const fillSpan = (n: number) =>
    Object.fromEntries([1, 2, 3, 4].map((c) => [`--s${c}`, String(n % c === 0 ? c : c - (n % c))])) as React.CSSProperties;
  const arrow = (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
  /** Filler for the busiest city's grid: a short contact prompt. */
  const helpTile = (n: number) => (
    <li className="dir-fill @container" style={fillSpan(n)}>
      <Link
        href="/contact"
        className="grain group/help relative flex h-full min-h-[11.25rem] flex-col justify-between gap-5 overflow-hidden rounded-[1.25rem] bg-forest p-5 text-cream sm:p-6 lg:min-h-[12.375rem] @lg:flex-row @lg:items-end"
      >
        <span className="relative z-10 block max-w-[30rem]">
          <span className="mb-1.5 block text-[0.68rem] font-semibold tracking-[0.18em] text-turmeric uppercase">{t.stores.helpEyebrow}</span>
          <span className="block font-display text-[1.35rem] leading-[1.2] @lg:text-[1.6rem]">{t.stores.helpTitle}</span>
          <span className="mt-2 hidden text-sm text-cream/75 @lg:block">{t.stores.helpBody}</span>
        </span>
        <span className="relative z-10 inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-turmeric px-4 py-2.5 text-sm font-semibold text-forest-deep transition-transform duration-300 group-hover/help:translate-x-0.5 @lg:self-end">
          {t.stores.helpCta} {arrow}
        </span>
      </Link>
    </li>
  );
  /** Filler for the shared grid: head office's number, big, one tap to call. */
  const callTile = (n: number) => (
    <li className="dir-fill @container" style={fillSpan(n)}>
      <a
        href={telHref(settings.phone)}
        className="group/call relative flex h-full min-h-[11.25rem] flex-col justify-between gap-4 overflow-hidden rounded-[1.25rem] bg-turmeric p-5 text-forest-deep sm:p-6 lg:min-h-[12.375rem] @lg:flex-row @lg:items-end"
      >
        <span className="block">
          <span className="mb-1.5 block text-[0.68rem] font-semibold tracking-[0.18em] uppercase">{t.stores.callEyebrow}</span>
          <span className="block font-display text-[clamp(1.7rem,9cqi,2.6rem)] leading-none tracking-tight tabular-nums">{settings.phone}</span>
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm @lg:flex-col @lg:items-end">
          <span className="text-forest-deep/75">{officeHours}</span>
          <span className="inline-flex items-center gap-2 font-semibold">
            {t.stores.callCta} <span className="transition-transform duration-300 group-hover/call:translate-x-0.5">{arrow}</span>
          </span>
        </span>
      </a>
    </li>
  );
  const smallStores = smallCities.flatMap(([, list]) => list);

  return (
    <>
      <JsonLd data={storeListLd(retail, t.stores.listName, await getLocale())} />
      <PageHero
        eyebrow={t.common.storeLocator}
        title={t.stores.finderTitle}
        intro={t.stores.finderIntro(retail.length)}
        crumbs={[{ name: t.common.storeLocator, path: PATH }]}
      />
      {/* Stores in each city */}
      <section className="container-x pt-8 lg:pt-10">
        <div className="rounded-[var(--radius-card)] bg-paper p-5 sm:p-8 lg:p-10">
          <p className="eyebrow text-leaf">{t.stores.byCityEyebrow}</p>
          <SplitHeading as="h2" text={t.stores.byCityTitle} className="mt-3 font-display text-title text-forest" accentClassName="italic text-chili" />
          <div className="mt-6 space-y-7 lg:mt-8">
            {provinces.map(({ province, total, cities }) => (
              <div key={province}>
                <h3 className="flex flex-wrap items-baseline gap-x-3 border-b border-ink/10 pb-2.5 text-[0.75rem] font-semibold tracking-[0.2em] text-muted uppercase">
                  <span className="text-ink">{t.provinceNames[province]}</span>
                  <span>{t.flyers.stores(total)}</span>
                </h3>
                <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-3">
                  {cities.map(([city, n]) => {
                    const name = t.places[city as keyof typeof t.places] ?? city;
                    return (
                      <li key={city}>
                        <Link
                          href={cityPath(city)}
                          aria-label={t.stores.seeCity(name, n)}
                          className="group flex h-full flex-col rounded-2xl bg-white p-4 ring-1 ring-ink/[0.07] transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:ring-2 hover:ring-leaf sm:p-5"
                        >
                          <span className="flex items-baseline gap-1.5">
                            <span className="font-display text-[2.25rem] leading-none text-leaf tabular-nums sm:text-[2.75rem]">{n}</span>
                            <span className="text-sm text-muted">{t.stores.storeUnit(n)}</span>
                          </span>
                          <span className="mt-2 flex items-center justify-between gap-2 font-semibold text-ink group-hover:text-leaf">
                            {name}
                            <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                              <path d="m9 6 6 6-6 6" />
                            </svg>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-x py-10 lg:py-10">
        <StoreLocator stores={stores} />
      </section>

      {/* Crawlable directory: every store linked by city, and the anchor each city card points at. */}
      <section className="container-x pb-16 sm:pb-24 lg:pb-32">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-ink/15 pb-4">
          <h2 className="font-display text-title text-forest">{t.stores.allLocations}</h2>
          <p className="text-[0.75rem] font-semibold tracking-[0.2em] text-muted uppercase tabular-nums">{t.flyers.stores(retail.length)}</p>
        </div>
        {/* A city with many stores (Surrey) gets its own grid; every other city shares one
            grid, each card naming its city, so no city leaves a half-empty row. */}
        {bigCities.map(([city, list]) => {
          const name = t.places[city as keyof typeof t.places] ?? city;
          return (
            <Reveal key={city} className="mt-10">
              {groupHeading(name, list.length, cityPath(city), t.stores.seeCity(name, list.length))}
              <ul className={cardGrid}>
                {list.map((s, i) => storeCard(s, i === 0))}
                {helpTile(list.length)}
              </ul>
            </Reveal>
          );
        })}
        {smallStores.length > 0 && (
          <Reveal className="mt-14">
            {groupHeading(t.stores.moreCities, smallStores.length)}
            <ul className={cardGrid}>
              {smallStores.map((s, i) => storeCard(s, i === 0 || smallStores[i - 1].locality !== s.locality))}
              {callTile(smallStores.length)}
            </ul>
          </Reveal>
        )}
      </section>
    </>
  );
}
