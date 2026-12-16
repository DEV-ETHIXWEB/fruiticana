import Image from "next/image";
import { getLocale, getT } from "@/i18n/server";
import { PageHero } from "@/components/page/PageHero";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { getPage } from "@/lib/content";
import { metaFromPage } from "@/lib/seo";

const PATH = "/forced-and-child-labour-report-2024-25";
const PDF = "/docs/forced-and-child-labour-report-2024-25.pdf";
const PAGES = 7;

export async function generateMetadata() {
  return metaFromPage(await getPage("forced-and-child-labour-report-2024-25"), PATH, await getLocale());
}

export default async function ReportPage() {
  const t = await getT();
  const page = await getPage("forced-and-child-labour-report-2024-25");
  return (
    <>
      <PageHero eyebrow={page.eyebrow} title={page.title} intro={page.intro} crumbs={[{ name: t.nav.community, path: "/blog" }, { name: t.nav.report, path: PATH }]}>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href={PDF} variant="primary" target="_blank" arrow={false}>
            <span className="inline-flex items-center gap-2">
              <Icon name="external" className="size-4" /> {t.pages.openReport}
            </span>
          </ButtonLink>
          <ButtonLink href={PDF} variant="ghost" download arrow={false}>
            <span className="inline-flex items-center gap-2">
              <Icon name="download" className="size-4" /> {t.pages.downloadPdf}
            </span>
          </ButtonLink>
        </div>
      </PageHero>
      <section className="container-x py-12 sm:py-16 lg:py-20">
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-ink/10">
          <div className="flex items-center justify-between border-b border-ink/10 px-6 py-4 text-sm">
            <span className="font-medium">{t.pages.fiscalYear}</span>
            <span className="shrink-0 whitespace-nowrap text-muted">{t.pages.reportPages(PAGES)}</span>
          </div>
          {/* Punjabi only: the official report itself is published in English */}
          {t.pages.reportLanguageNote && <p className="border-b border-ink/10 bg-paper/60 px-6 py-3 text-sm text-ink-soft">{t.pages.reportLanguageNote}</p>}
          {/* Rendered page images: readable on every device, no PDF plugin needed */}
          {/* Two-page spreads from md up so a page never exceeds the screen; tap a page to read it full size */}
          <ol className="grid gap-px bg-ink/10 md:grid-cols-2">
            {Array.from({ length: PAGES }, (_, i) => (
              <li key={i} id={`page-${i + 1}`} className="scroll-mt-28 bg-white">
                <a href={`/docs/report-p${i + 1}.jpg`} target="_blank" rel="noopener noreferrer" className="group relative block" aria-label={t.pages.openReportPage(i + 1, PAGES)}>
                <Image
                  src={`/docs/report-p${i + 1}.jpg`}
                  alt={t.pages.reportPageAlt(i + 1, PAGES)}
                  width={1222}
                  height={1580}
                  sizes="(min-width: 768px) 36rem, 100vw"
                  preload={i === 0}
                  className="h-auto w-full"
                />
                <span className="absolute right-3 bottom-3 rounded-full bg-forest/85 px-3 py-1.5 text-xs font-semibold text-cream opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {t.pages.reportPageLink(i + 1)}
                </span>
                </a>
              </li>
            ))}
            {/* An odd page count leaves the last cell of the spread empty: a contents card
                fills it, each section linking to its page. */}
            <li className="flex flex-col bg-paper/60 p-6 sm:p-10 lg:p-12">
              <p className="text-[0.75rem] font-semibold tracking-[0.18em] text-leaf uppercase">{t.pages.reportContentsEyebrow}</p>
              <h2 className="mt-2 font-display text-title text-forest">{t.pages.reportContentsTitle}</h2>
              <ol className="mt-6 divide-y divide-ink/10 border-y border-ink/10">
                {t.pages.reportSections.map(([title, pageNo], i) => (
                  <li key={title}>
                    <a href={`#page-${pageNo}`} className="group flex items-baseline gap-4 py-3 text-[0.95rem] transition-colors hover:text-forest">
                      <span className="w-5 shrink-0 font-display text-leaf tabular-nums">{i + 1}</span>
                      <span className="flex-1 text-ink group-hover:text-forest">{title}</span>
                      <span className="shrink-0 text-xs text-muted tabular-nums">{t.pages.reportPageShort(Number(pageNo))}</span>
                    </a>
                  </li>
                ))}
              </ol>
              <div className="mt-auto flex flex-wrap gap-3 pt-8">
                <ButtonLink href={PDF} variant="primary" download arrow={false}>
                  <span className="inline-flex items-center gap-2">
                    <Icon name="download" className="size-4" /> {t.pages.downloadPdf}
                  </span>
                </ButtonLink>
              </div>
            </li>
          </ol>
        </div>
      </section>
    </>
  );
}
