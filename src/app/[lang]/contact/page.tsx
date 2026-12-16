import { ContactForm } from "@/components/forms/ContactForm";
import { telHref } from "@/lib/site";
import { Reveal } from "@/components/motion/primitives";
import { PageHero } from "@/components/page/PageHero";
import { RichText } from "@/components/page/RichText";
import { StoreMap } from "@/components/stores/StoreMap";
import { Icon } from "@/components/ui/Icon";
import { getPage, getRetailStores, getSettings, getStores } from "@/lib/content";
import { metaFromPage } from "@/lib/seo";
import { formatHours } from "@/lib/hours";
import { getLocale, getT } from "@/i18n/server";

const PATH = "/contact";
export async function generateMetadata() {
  return metaFromPage(await getPage("contact"), PATH, await getLocale());
}

export default async function ContactPage() {
  const [page, settings, stores, all, t, lang] = await Promise.all([getPage("contact"), getSettings(), getRetailStores(), getStores(), getT(), getLocale()]);
  const office = all.find((s) => s.isHeadOffice);
  const tel = telHref(settings.phone);
  return (
    <>
      <PageHero eyebrow={page.eyebrow} title={t.contact.title} intro={page.intro} crumbs={[{ name: t.common.contact, path: PATH }]} />
      {/* Row one: the form (70%) beside the head-office details (30%), ending on the same line
          (the green card stretches to the form's height). On phones the form comes first, right
          under the title, so a customer can start writing at once; the details follow.
          Row two: the map, full width. */}
      <section className="container-x pt-10 pb-16 lg:pt-12 lg:pb-20">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] lg:items-stretch lg:gap-8 xl:gap-10">
          {/* First-screen content uses the CSS entrance (no JavaScript), so it paints immediately. */}
          <aside className="flex flex-col gap-6">
            <div className="enter-rise hidden text-[0.95rem] lg:block" style={{ animationDelay: "0.25s" }}>
              <RichText value={page.body} />
            </div>
            <div className="enter-rise flex flex-1 flex-col" style={{ animationDelay: "0.35s" }}>
              <div className="grain relative flex flex-1 flex-col overflow-hidden rounded-[var(--radius-card)] bg-forest p-6 text-cream sm:p-7">
                <div className="relative z-10 flex flex-1 flex-col justify-between gap-5">
                  <div className="space-y-5">
                    <p className="text-[0.75rem] font-semibold tracking-[0.18em] text-turmeric uppercase">{t.common.headOffice}</p>
                    <address className="text-base not-italic xl:text-lg">
                      {settings.headOffice.street},
                      <br />
                      {settings.headOffice.locality}, {settings.headOffice.province} {settings.headOffice.postalCode}
                    </address>
                  </div>
                  <div className="space-y-2.5 border-t border-cream/15 pt-5">
                    <a href={tel} className="flex items-center gap-3 hover:text-turmeric">
                      <Icon name="phone" className="size-4 shrink-0" /> {settings.phone}
                    </a>
                    <a href={`mailto:${settings.email}`} className="flex items-center gap-3 break-all hover:text-turmeric">
                      <Icon name="mail" className="size-4 shrink-0" /> {settings.email}
                    </a>
                    <a href={`mailto:${settings.jobsEmail}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 hover:text-turmeric">
                      <Icon name="heart" className="size-4 shrink-0" /> {settings.jobsEmail} <span className="text-xs text-cream/75">{t.contact.careersTag}</span>
                    </a>
                  </div>
                  {/* address, contacts and hours spread evenly down the card, which is as tall as the form */}
                  <p className="flex items-center gap-3 border-t border-cream/15 pt-5 text-sm text-cream/80">
                    <Icon name="clock" className="size-4 shrink-0" /> {t.contact.officeHours(office ? formatHours(office, lang) : formatHours({ opens: "09:00", closes: "17:00" }, lang))}
                  </p>
                </div>
              </div>
            </div>
          </aside>
          <div className="enter-rise order-first flex lg:order-none" style={{ animationDelay: "0.3s" }}>
            <div className="relative flex-1 rounded-[var(--radius-card)] bg-white p-6 ring-1 ring-ink/[0.06] sm:p-8">
              <h2 className="mb-6 font-display text-title text-forest">{t.contact.leaveMessage}</h2>
              <ContactForm stores={stores.map((s) => `${s.name} (${s.locality})`)} />
            </div>
          </div>
        </div>

        {office && (
          <Reveal delay={0.1} className="mt-6 lg:mt-8 xl:mt-10">
            <div className="relative h-[clamp(20rem,34vw,27rem)] overflow-hidden rounded-[var(--radius-card)] bg-paper ring-1 ring-ink/10">
              <StoreMap lat={office.lat} lng={office.lng} label={t.contact.mapLabel} />
              <div className="pointer-events-none absolute inset-x-3 top-3 flex sm:inset-x-auto sm:top-5 sm:left-5">
                <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white/95 px-4 py-3 shadow-[0_14px_34px_-16px_rgb(15_59_38/0.45)] ring-1 ring-ink/[0.06] backdrop-blur-sm sm:px-5">
                  <span className="min-w-0">
                    <span className="block text-[0.7rem] font-semibold tracking-[0.16em] text-leaf uppercase">{t.common.headOffice}</span>
                    <span className="block text-sm font-medium text-ink">
                      {settings.headOffice.street}, {settings.headOffice.locality}
                    </span>
                  </span>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`Fruiticana ${settings.headOffice.street}, ${settings.headOffice.locality}, ${settings.headOffice.province}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3.5 py-2 text-[0.8rem] font-semibold text-cream transition-colors hover:bg-leaf"
                  >
                    <Icon name="directions" className="size-3.5" /> {t.stores.getDirections}
                  </a>
                </div>
              </div>
            </div>
          </Reveal>
        )}
      </section>
    </>
  );
}
