import { ApplyForm } from "@/components/forms/ApplyForm";
import { Reveal } from "@/components/motion/primitives";
import { ContentPage } from "@/components/page/ContentPage";
import { JsonLd } from "@/components/ui/JsonLd";
import { formatDate } from "@/i18n/format";
import { getLocale, getT } from "@/i18n/server";
import { getJobs, getPage, getRetailStores, getSettings } from "@/lib/content";
import { jobPostingLd, metaFromPage } from "@/lib/seo";

const PATH = "/employment";
export async function generateMetadata() {
  return metaFromPage(await getPage("employment"), PATH, await getLocale());
}

export default async function Page() {
  const [t, lang] = await Promise.all([getT(), getLocale()]);
  const [page, settings, jobs, stores] = await Promise.all([getPage("employment"), getSettings(), getJobs(), getRetailStores()]);
  const c = t.careers;
  // a job's store, matched by name, gives its address; otherwise head office
  const provinces = new Set(stores.map((s) => s.province)).size;
  const stats: [string, string][] = [
    [String(settings.founded), c.statFounded],
    [String(stores.length), c.statStores],
    [String(provinces), c.statProvinces],
  ];
  const placeOf = (store?: string) => stores.find((s) => store && s.name.toLowerCase() === store.toLowerCase()) ?? settings.headOffice;

  return (
    <>
      {jobs.length > 0 && <JsonLd data={jobs.map((j) => jobPostingLd(j, placeOf(j.store), lang))} />}
      <ContentPage
        page={page}
        path={PATH}
        parent={{ name: t.nav.ourCompany, path: "/our-company" }}
        facts={[
          { icon: "heart", title: t.pages.customerFirst, body: t.pages.customerFirstBody },
          { icon: "sparkle", title: t.pages.positive, body: t.pages.positiveBody },
        ]}
        lead={
          <dl className="mt-10 grid max-w-[44rem] grid-cols-3 divide-x divide-ink/10 rounded-2xl bg-white ring-1 ring-ink/[0.06]">
            {stats.map(([value, label]) => (
              <div key={label} className="flex flex-col-reverse gap-1 px-4 py-5 sm:px-6 sm:py-6">
                <dt className="text-[0.72rem] font-semibold tracking-[0.12em] text-muted uppercase sm:text-[0.75rem]">{label}</dt>
                <dd className="font-display text-[clamp(1.9rem,4vw,2.75rem)] leading-none text-forest tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        }
        aside={
          <div className="rounded-2xl bg-forest p-6 text-cream">
            <p className="text-[0.75rem] font-semibold tracking-[0.18em] text-turmeric uppercase">{c.orEmail}</p>
            <p className="mt-2 font-display text-2xl">{t.pages.sendResume}</p>
            <p className="mt-2 text-sm text-cream/70">{t.pages.whichStore}</p>
            <a href={`mailto:${settings.jobsEmail}?subject=${encodeURIComponent("Employment application")}`} className="mt-4 block rounded-full bg-cream px-4 py-3 text-center text-sm font-semibold text-forest transition-colors hover:bg-white">
              {settings.jobsEmail}
            </a>
          </div>
        }
        after={
          <section id="apply" className="container-x grid scroll-mt-28 gap-10 pb-14 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,40rem)] lg:gap-16 xl:gap-24">
            <div>
              <h2 className="font-display text-title text-forest">{c.openRoles}</h2>
              {jobs.length === 0 ? (
                <p className="mt-3 max-w-[36rem] text-ink-soft">{c.noRoles}</p>
              ) : (
                <ul className="mt-6 space-y-3">
                  {jobs.map((j) => (
                    <li key={j.id} id={`job-${j.id}`} className="scroll-mt-28 rounded-2xl bg-paper/70 p-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="font-display text-xl text-ink">{j.title}</h3>
                        <span className="text-xs font-semibold tracking-wide text-leaf uppercase">{c.employmentType[j.type]}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {j.store || t.common.headOffice} · {c.posted(formatDate(j.posted, lang))}
                      </p>
                      <p className="mt-3 text-[0.95rem] whitespace-pre-line text-ink-soft">{j.description}</p>
                      <a href={`?position=${encodeURIComponent(j.title)}#apply-form`} className="mt-4 inline-flex text-sm font-semibold text-chili-deep hover:underline">
                        {c.applyNow} →
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {/* How an application travels: fills the column beside the form with what a
                  candidate actually wants to know next. */}
              <div className="mt-10">
                <p className="text-[0.75rem] font-semibold tracking-[0.18em] text-leaf uppercase">{c.howEyebrow}</p>
                <ol className="mt-5 space-y-3">
                  {c.howSteps.map(([title, body], i) => (
                    <li key={title} className="flex gap-4 rounded-2xl bg-paper/70 p-5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest font-display text-lg text-cream tabular-nums">{i + 1}</span>
                      <span>
                        <span className="block font-semibold text-ink">{title}</span>
                        <span className="mt-1 block text-sm text-ink-soft">{body}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <Reveal>
              <div id="apply-form" className="scroll-mt-28 rounded-[var(--radius-card)] bg-white p-6 ring-1 ring-ink/[0.06] sm:p-8">
                <h2 className="font-display text-title text-forest">{c.applyTitle}</h2>
                <p className="mt-2 mb-6 text-ink-soft">{c.applyIntro}</p>
                <ApplyForm positions={jobs.map((j) => j.title)} stores={stores.map((s) => s.name)} />
              </div>
            </Reveal>
          </section>
        }
      />
    </>
  );
}
