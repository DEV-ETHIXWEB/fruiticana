"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { AnimatePresence, m } from "motion/react";
import { useActionState, useEffect, useState } from "react";
import Link from "@/i18n/Link";
import { track } from "@/lib/track";
import { keepValues } from "./useKeepValues";
import { sendContact, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/Button";
import { Icon3D } from "@/components/ui/Icon3D";

const topics = ["General", "Store feedback", "Product request", "Party & bulk orders", "Careers", "Media & partnerships"] as const;

/**
 * Today where the stores are. `new Date().toISOString()` is UTC, so from 4pm Pacific onwards
 * it already reads as tomorrow and the date picker refused the current day.
 */
const todayInBC = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function Field({ label, name, error, required, children }: { label: string; name: string; error?: string; required?: boolean; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div>
      <label htmlFor={name} className="flex items-baseline justify-between text-sm font-medium text-ink">
        {label}
        {required ? <span className="text-xs font-normal text-muted">{t.forms.required}</span> : <span className="text-xs font-normal text-muted">{t.forms.optional}</span>}
      </label>
      <div className="mt-1.5">{children}</div>
      <AnimatePresence>
        {error && (
          <m.p id={`${name}-error`} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1.5 text-sm text-chili-deep">
            {error}
          </m.p>
        )}
      </AnimatePresence>
    </div>
  );
}

const input =
  "w-full rounded-2xl bg-cream px-4 py-3 text-[0.95rem] text-ink ring-1 ring-ink/10 outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-leaf aria-[invalid=true]:ring-chili";

export function ContactForm({ stores }: { stores: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendContact, { status: "idle" });
  const { t, lang } = useI18n();
  const [startedAt] = useState(() => Date.now());
  const [topic, setTopic] = useState<(typeof topics)[number]>(topics[0]);
  const e = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.status === "success") track("Contact sent", { topic });
  }, [state.status, topic]);

  if (state.status === "success") {
    return (
      <m.div role="status" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="grid place-items-center rounded-[var(--radius-card)] bg-leaf p-12 text-center text-white">
        <Icon3D name="check" className="size-20" />
        <p className="mt-6 font-display text-3xl">{t.forms.sent}</p>
        <p className="mt-3 max-w-sm text-white/90">{state.message}</p>
      </m.div>
    );
  }

  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="space-y-4">
      <input type="hidden" name="_t" value={startedAt} />
      <input type="hidden" name="lang" value={lang} />
      <div aria-hidden className="absolute -left-[9999px]">
        <label htmlFor="company_website">{t.forms.honeypot}</label>
        <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.forms.name} name="name" error={e.name} required>
          <input id="name" name="name" autoComplete="name" required aria-invalid={Boolean(e.name)} aria-describedby={e.name ? "name-error" : undefined} className={input} />
        </Field>
        <Field label={t.forms.email} name="email" error={e.email} required>
          <input id="email" name="email" type="email" autoComplete="email" required aria-invalid={Boolean(e.email)} aria-describedby={e.email ? "email-error" : undefined} className={input} />
        </Field>
        <Field label={t.forms.phone} name="phone" error={e.phone}>
          <input id="phone" name="phone" type="tel" autoComplete="tel" aria-invalid={Boolean(e.phone)} className={input} />
        </Field>
        <Field label={t.forms.yourStore} name="store">
          <select id="store" name="store" defaultValue="" className={`${input} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%237b7566%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:1.1rem] bg-[right_1rem_center] bg-no-repeat pr-10`}>
            <option value="">{t.forms.notSpecific}</option>
            {stores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-ink">{t.forms.about}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {topics.map((tp, i) => (
            <label key={tp} className="cursor-pointer">
              <input type="radio" name="topic" value={tp} defaultChecked={i === 0} onChange={() => setTopic(tp)} className="peer sr-only" />
              <span className="inline-block rounded-full bg-cream px-4 py-2 text-sm text-ink-soft ring-1 ring-ink/10 transition peer-checked:bg-forest peer-checked:text-cream peer-checked:ring-forest peer-focus-visible:ring-2 peer-focus-visible:ring-chili">
                {t.forms.topics[tp]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {topic === "Party & bulk orders" && (
        <m.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3 rounded-2xl bg-paper p-4">
          <p className="text-sm text-ink-soft">{t.forms.partyHint}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.forms.eventDate} name="eventDate" error={e.eventDate}>
              <input id="eventDate" name="eventDate" type="date" min={todayInBC()} aria-invalid={Boolean(e.eventDate)} className={input} />
            </Field>
            <Field label={t.forms.guests} name="guests" error={e.guests}>
              <input id="guests" name="guests" type="number" inputMode="numeric" min={1} max={99999} aria-invalid={Boolean(e.guests)} aria-describedby={e.guests ? "guests-error" : undefined} className={input} />
            </Field>
          </div>
        </m.div>
      )}
      <Field label={t.forms.message} name="message" error={e.message} required>
        <textarea id="message" name="message" rows={3} required aria-invalid={Boolean(e.message)} aria-describedby={e.message ? "message-error" : undefined} className={`${input} resize-y`} />
      </Field>
      <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p aria-live="polite" className={`text-sm ${state.status === "error" ? "text-chili-deep" : "text-muted"}`}>
            {state.status === "error" ? state.message : t.forms.replyNote}
          </p>
          <ConsentNote />
        </div>
        <Button type="submit" variant="chili" disabled={pending} arrow className="shrink-0">
          {pending ? t.forms.sending : t.forms.send}
        </Button>
      </div>
    </form>
  );
}

/** "By sending, you agree to our privacy policy." in the visitor's language. */
export function ConsentNote() {
  const { t } = useI18n();
  return (
    <p className="text-xs text-muted">
      {t.forms.consentBefore}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-leaf">
        {t.forms.consentLink}
      </Link>
      {t.forms.consentAfter}
    </p>
  );
}
