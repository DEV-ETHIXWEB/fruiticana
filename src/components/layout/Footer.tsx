import { PoweredBy } from "@/components/ui/PoweredBy";
import Link from "@/i18n/Link";
import { agencyCredit, telHref } from "@/lib/site";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { BrandIcon, Icon, socialBrand } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import type { SiteSettings, Store } from "@/lib/content/types";
import { cityPath } from "@/lib/cities";
import { LanguageSwitcher } from "@/i18n/LanguageSwitcher";
import { getT } from "@/i18n/server";
import { BackToTop } from "./BackToTop";

/* Same menu as the legacy footer, in the same order. Labels come from the dictionary. */
const menu = [
  { key: "home", href: "/" },
  { key: "ourCompany", href: "/our-company" },
  { key: "community", href: "/blog" },
  { key: "indican", href: "/indican" },
  { key: "storeLocator", href: "/storefinder" },
  { key: "weeklySpecials", href: "/flyers" },
  { key: "careers", href: "/employment" },
  { key: "contact", href: "/contact" },
] as const;

const explore = [
  { key: "commitment", href: "/commitment-to-quality" },
  { key: "farmToTable", href: "/farm-to-table" },
  { key: "rajanMangoes", href: "/mangoes" },
  { key: "events", href: "/events" },
  { key: "report", href: "/forced-and-child-labour-report-2024-25" },
] as const;

const heading = "text-[0.75rem] font-semibold tracking-[0.2em] text-forest uppercase";
const link = "text-[0.9rem] text-ink/85 transition-colors hover:text-chili-deep";

export async function Footer({ settings, stores }: { settings: SiteSettings; stores: Store[] }) {
  const t = await getT();
  const label = (key: string) => (key in t.common ? t.common[key as keyof typeof t.common] : t.nav[key as keyof typeof t.nav]);
  const tel = telHref(settings.phone);
  const retail = stores.filter((s) => !s.isHeadOffice);
  const cities = Object.entries(
    retail.reduce<Record<string, number>>((acc, s) => ((acc[s.locality] = (acc[s.locality] ?? 0) + 1), acc), {}),
  ).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  // The weekly flyer's yellow, as the client asked: dark ink and brand green on it, all WCAG AA.
  return (
    <footer className="relative overflow-hidden border-t border-ink/10 bg-flyer text-ink">
      {/* Phones: 2 cols. md-lg: brand row, 3 link columns, newsletter row. xl: single 12-col row. */}
      <div className="container-x relative z-10 grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:grid-cols-3 md:gap-x-8 xl:grid-cols-12 xl:gap-8 xl:py-14">
        {/* Brand */}
        <div className="col-span-2 md:col-span-3 md:flex md:items-end md:justify-between md:gap-8 xl:col-span-3 xl:block">
          <div>
          <Link href="/" aria-label={t.common.homeLink} className="inline-flex">
            <Logo tone="color" className="w-[220px] sm:w-[244px]" />
          </Link>
          <p className="mt-4 max-w-[17rem] text-[0.9rem] leading-relaxed text-ink/80">
            {t.footer.tagline(settings.founded)}
          </p>
          </div>
          <ul className="mt-6 flex shrink-0 gap-3 md:mt-0 xl:mt-6" aria-label={t.footer.socialList}>
            {settings.socials.map((s) => (
              <li key={s.href}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.footer.social(s.label)}
                  className="group/social grid size-12 place-items-center rounded-full bg-forest text-cream shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_10px_20px_-10px_rgb(0_58_26/0.7)] transition-[transform,background-color,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:bg-forest-deep hover:shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_16px_26px_-12px_rgb(0_58_26/0.8)] focus-visible:-translate-y-0.5"
                >
                  <BrandIcon name={socialBrand(s.label)} className="size-8 transition-transform duration-300 ease-out group-hover/social:scale-110" />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <nav aria-label={t.footer.menu} className="xl:col-span-2">
          <h2 className={heading}>{t.footer.menu}</h2>
          <ul className="mt-4 space-y-2">
            {menu.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className={link}>
                  {label(m.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t.footer.explore} className="xl:col-span-2">
          <h2 className={heading}>{t.footer.explore}</h2>
          <ul className="mt-4 space-y-2">
            {explore.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className={link}>
                  {label(m.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="col-span-2 md:col-span-1 xl:col-span-2">
          <h2 className={heading}>{t.common.headOffice}</h2>
          <address className="mt-4 text-[0.9rem] leading-relaxed text-ink/85 not-italic">
            {settings.headOffice.street}
            <br />
            {settings.headOffice.locality}, {settings.headOffice.province} {settings.headOffice.postalCode}
          </address>
          <div className="mt-3 flex flex-col gap-2 text-[0.9rem]">
            <a href={tel} className="inline-flex items-center gap-2 text-ink hover:text-chili-deep">
              <Icon name="phone" className="size-3.5 text-forest" /> {settings.phone}
            </a>
            <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 text-ink hover:text-chili-deep">
              <Icon name="mail" className="size-3.5 text-forest" /> {settings.email}
            </a>
          </div>
        </div>

        <div className="col-span-2 md:col-span-3 md:grid md:grid-cols-[1fr_minmax(0,26rem)] md:items-center md:gap-8 md:border-t md:border-ink/15 md:pt-8 xl:col-span-3 xl:block xl:border-0 xl:pt-0">
          <div>
            <h2 className={heading}>{t.footer.newsletterTitle}</h2>
            <p className="mt-4 mb-4 text-[0.9rem] text-ink/80 md:mb-0 xl:mb-4">{t.footer.newsletterBody}</p>
          </div>
          <div>
            <NewsletterForm tone="light" compact />
            {settings.whatsappUrl && (
              <a
                href={settings.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-track="WhatsApp channel"
                className="mt-1 inline-flex items-center gap-2 px-5 text-[0.85rem] font-semibold text-forest hover:text-chili-deep"
              >
                <Icon name="whatsapp" className="size-4" /> {t.footer.whatsapp}
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Locations strip: every city links straight to its stores */}
      <div className="relative z-10 border-t border-ink/15">
        <div className="container-x flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:gap-6">
          <Link href="/storefinder" className="group inline-flex shrink-0 items-center gap-2 text-[0.9rem] font-semibold text-forest hover:text-chili-deep">
            <Icon name="pin" className="size-4" strokeWidth={2} /> {t.footer.storesCount(retail.length)}
            <Icon name="chevron" className="size-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
          </Link>
          <ul className="hidden flex-wrap gap-1.5 sm:flex" aria-label={t.footer.storesByCity}>
            {cities.map(([city, n]) => (
              <li key={city}>
                <Link
                  href={cityPath(city)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/55 px-3 py-1 text-[0.78rem] text-ink ring-1 ring-ink/10 transition hover:bg-forest hover:text-white"
                >
                  {t.places[city as keyof typeof t.places] ?? city} <span className="opacity-70">{n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="relative z-10 border-t border-ink/15">
        <div className="container-x flex flex-col gap-3 pt-5 pb-24 text-[0.78rem] text-ink/75 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {t.footer.rights(new Date().getFullYear())} <span className="ml-1 inline-block font-display whitespace-nowrap text-forest italic">{t.footer.slogan}</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <LanguageSwitcher variant="text" tone="light" className="text-forest" />
            <Link href="/privacy" className="hover:text-ink hover:underline">
              {t.footer.privacy}
            </Link>
            <Link href="/site-map" className="hover:text-ink hover:underline">
              {t.footer.siteMap}
            </Link>
            <Link href="/forced-and-child-labour-report-2024-25" className="hover:text-ink hover:underline">
              {t.footer.supplyChain}
            </Link>
            {agencyCredit && <PoweredBy label={t.common.poweredBy} />}
            <BackToTop />
          </div>
        </div>
      </div>
    </footer>
  );
}
