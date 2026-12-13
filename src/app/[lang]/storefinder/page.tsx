import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { Reveal, SplitHeading } from "@/components/motion/primitives";
import { PageHero } from "@/components/page/PageHero";
import { StoreLocator } from "@/components/stores/StoreLocator";
import { JsonLd } from "@/components/ui/JsonLd";
import { getRetailStores, getStores } from "@/lib/content";
import { getLocale, getT } from "@/i18n/server";
import { pageMetadata, storeListLd } from "@/lib/seo";
import { citySlug } from "@/lib/site";
import { cityPath } from "@/lib/cities";

const PATH = "/storefinder";
export async function generateMetadata(): Promise<Metadata> {
  const [t, lang] = await Promise.all([getT(), getLocale()]);
  return pageMetadata({ title: t.stores.finderMetaTitle, description: t.stores.finderMetaDescription, path: PATH, absoluteTitle: true, lang });
}

export default async function StoreFinderPage() {
  const t = await getT();
  const [stores, retail] = await Promise.all([getStores(), getRetailStores()]);
  const byCity = Object.entries(
    retail.reduce<Record<string, typeof retail>>((acc, s) => {
      (acc[s.locality] ||= []).push(s);
      return acc;
    }, {}),
  ).sort(([a], [b]) => a.localeCompare(b));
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

      {/* Crawlable directory: every store linked by city */}
      <section className="container-x pb-16 sm:pb-24 lg:pb-32">
        <h2 className="font-display text-title text-forest">{t.stores.allLocations}</h2>
        <div className="mt-10 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {byCity.map(([city, list], i) => (
            <Reveal key={city} delay={(i % 4) * 0.05} id={citySlug(city)} className="scroll-mt-28">
              <h3 className="border-b border-ink/10 pb-3 text-[0.75rem] font-semibold tracking-[0.2em] text-muted uppercase">
                <Link href={cityPath(city)} className="flex items-baseline justify-between hover:text-leaf">
                  {t.places[city as keyof typeof t.places] ?? city} <span>{t.flyers.stores(list.length)}</span>
                </Link>
              </h3>
              <ul className="mt-4 space-y-3">
                {list.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/storefinder/${s.slug}`} className="group block">
                      <span className="font-medium text-ink group-hover:text-leaf">{s.name}</span>
                      <span className="block text-sm text-muted">{s.street}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
