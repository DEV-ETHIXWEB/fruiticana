"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/i18n/I18nProvider";
import Link from "@/i18n/Link";
import { prefersStill } from "@/lib/a11y";
import { formatKm } from "@/lib/geo";
import { formatHours, openState } from "@/lib/hours";
import { telHref } from "@/lib/site";
import { track } from "@/lib/track";
import { answer, nearestTo, starterChips, type Chip, type Contact, type Reply, type StoreLite } from "./assistant";
import { panelClass } from "./WidgetDock";

type Message = { id: number; from: "bot"; reply: Reply } | { id: number; from: "you"; text: string };

let storeList: Promise<StoreLite[]> | null = null;
/** The store list, fetched once per visit; a failed fetch is tried again on the next question. */
const loadStores = () =>
  (storeList ??= fetch("/api/stores")
    .then((r) => (r.ok ? (r.json() as Promise<StoreLite[]>) : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      storeList = null;
      throw e;
    }));

const directions = (s: StoreLite) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`Fruiticana ${s.street}, ${s.locality}, ${s.province}`)}`;

export function AssistantPanel({ open, onClose, contact }: { open: boolean; onClose: () => void; contact: Contact }) {
  const { t, lang } = useI18n();
  const a = t.assistant;
  const welcome = (): Message => ({ id: 0, from: "bot", reply: { topic: "welcome", text: a.welcome, chips: starterChips(t) } });
  const [messages, setMessages] = useState<Message[]>(() => [welcome()]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const nextId = useRef(1);
  /** Bumped by "Start again", so an answer still on its way does not land in the new conversation. */
  const session = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    void loadStores().catch(() => {});
    // on a phone, focusing the field would throw the keyboard over the suggestions
    const target = window.matchMedia("(pointer: coarse)").matches ? closeButton.current : input.current;
    target?.focus({ preventScroll: true });
  }, [open]);

  // New messages scroll into view, showing the start of a long answer rather than its end.
  useEffect(() => {
    const box = log.current;
    const last = box?.querySelector<HTMLElement>("[data-message]:last-of-type");
    if (!box || !last || messages.length < 2) return;
    box.scrollTo({ top: last.offsetTop - 76, behavior: prefersStill() ? "instant" : "smooth" });
  }, [messages, busy]);

  const say = (reply: Reply) => setMessages((m) => [...m, { id: nextId.current++, from: "bot", reply }]);

  const failed = (text: string): Reply => ({ topic: "error", text, links: [{ label: t.common.storeLocator, href: "/storefinder" }, { label: `${a.call} ${contact.phone}`, href: telHref(contact.phone) }] });

  /** Runs one question; `work` returns the reply. Handles the typing state and a restart mid-answer. */
  const run = async (question: string, work: (stores: StoreLite[]) => Promise<Reply>) => {
    if (busy) return;
    const mine = session.current;
    setMessages((m) => [...m, { id: nextId.current++, from: "you", text: question }]);
    setBusy(true);
    let reply: Reply;
    try {
      reply = await work(await loadStores());
    } catch {
      reply = failed(a.dataFailed);
    }
    if (mine !== session.current) return;
    setBusy(false);
    say(reply);
    track("Assistant answer", { topic: reply.topic });
  };

  const ask = (question: string, shown = question) =>
    run(shown, async (stores) => {
      const reply = answer(question, { t, lang, stores, contact, now: new Date() });
      if (!reply.postal) return reply;
      const res = await fetch(`/api/geocode?postal=${encodeURIComponent(reply.postal)}`).catch(() => null);
      if (!res?.ok) {
        // not every postal code is in the lookup: stores sharing its first half are close by
        const area = answer(reply.postal.slice(0, 3), { t, lang, stores, contact, now: new Date() });
        if (area.stores) return area;
      }
      if (!res?.ok) return { topic: "postal", text: a.postalFailed, chips: [{ label: a.chips.useLocation, action: "locate" }] };
      const at = (await res.json()) as { lat: number; lng: number; label: string };
      return { topic: "postal", text: a.nearest(at.label), stores: nearestTo(at, stores) };
    });

  const locate = () =>
    run(a.chips.useLocation, async (stores) => {
      const at = await new Promise<GeolocationPosition | null>((done) => {
        if (!("geolocation" in navigator)) return done(null);
        navigator.geolocation.getCurrentPosition(done, () => done(null), { timeout: 10_000, maximumAge: 300_000 });
      });
      if (!at) return { topic: "location", text: a.locationFailed };
      return { topic: "location", text: a.nearest(""), stores: nearestTo({ lat: at.coords.latitude, lng: at.coords.longitude }, stores) };
    });

  const pick = (chip: Chip) => (chip.action === "locate" ? locate() : ask(chip.ask ?? chip.label, chip.label));

  const restart = () => {
    session.current++;
    setBusy(false);
    setMessages([welcome()]);
    setDraft("");
    input.current?.focus({ preventScroll: true });
  };

  /** Following a link on a phone closes the panel, which would otherwise cover the page it opened. */
  const followed = () => window.matchMedia("(max-width: 639px)").matches && onClose();

  const lastId = messages.at(-1)?.id;
  const bubble = "max-w-[88%] rounded-2xl px-4 py-2.5 text-[0.95rem] leading-relaxed whitespace-pre-line";

  return (
    <section role="dialog" aria-label={a.title} hidden={!open} className={`${panelClass} right-4 h-[36rem] lg:right-6`}>
      <header className="flex shrink-0 items-center gap-3 bg-forest py-3 pr-3 pl-4 text-cream">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/apple.svg" alt="" className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg leading-tight">{a.title}</h2>
          <p className="text-[0.8rem] text-cream/80">{a.subtitle}</p>
        </div>
        {messages.length > 1 && (
          <button type="button" onClick={restart} aria-label={a.restart} title={a.restart} className="grid size-10 place-items-center rounded-full hover:bg-cream/15 focus-visible:outline-turmeric">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.7M4.5 4v4.7h4.7" />
            </svg>
          </button>
        )}
        <button ref={closeButton} type="button" onClick={onClose} aria-label={a.close} className="grid size-10 place-items-center rounded-full hover:bg-cream/15 focus-visible:outline-turmeric">
          <Icon name="close" className="size-5" strokeWidth={2} />
        </button>
      </header>

      <div ref={log} role="log" aria-label={a.log} aria-busy={busy} tabIndex={0} className="relative flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 focus-visible:-outline-offset-2">
        {messages.map((msg) =>
          msg.from === "you" ? (
            <div key={msg.id} data-message className="flex justify-end">
              <p className={`${bubble} rounded-br-md bg-forest text-cream`}>{msg.text}</p>
            </div>
          ) : (
            <div key={msg.id} data-message className="widget-message space-y-2.5">
              <p className={`${bubble} w-fit rounded-bl-md bg-white ring-1 ring-ink/[0.06]`}>{msg.reply.text}</p>
              {msg.reply.stores && (
                <ul className="space-y-2">
                  {msg.reply.stores.map(({ store, km }) => (
                    <StoreCard key={store.slug} store={store} km={km} onFollow={followed} />
                  ))}
                </ul>
              )}
              {msg.reply.links && (
                <div className="flex flex-wrap gap-2">
                  {msg.reply.links.map((l) => {
                    const cls = "inline-flex min-h-11 items-center rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-leaf";
                    return l.href.startsWith("/") ? (
                      <Link key={l.href} href={l.href} onClick={followed} className={cls}>
                        {l.label}
                      </Link>
                    ) : (
                      <a key={l.href} href={l.href} {...(l.href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })} className={cls}>
                        {l.label}
                      </a>
                    );
                  })}
                </div>
              )}
              {/* suggestions belong to the latest answer only */}
              {msg.reply.chips && msg.id === lastId && !busy && (
                <div className="flex flex-wrap gap-2">
                  {msg.reply.chips.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => pick(c)}
                      className="min-h-11 rounded-full bg-white px-4 py-2 text-left text-sm font-semibold text-forest ring-1 ring-forest/30 transition-colors hover:bg-forest hover:text-cream"
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        {busy && (
          <p className={`${bubble} flex w-fit items-center gap-1.5 rounded-bl-md bg-white ring-1 ring-ink/[0.06]`}>
            <span className="sr-only">{a.typing}</span>
            {[0, 1, 2].map((i) => (
              <span key={i} aria-hidden className="widget-dot my-2 size-2 rounded-full bg-leaf" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </p>
        )}
      </div>

      <form
        className="shrink-0 border-t border-ink/10 bg-white p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const q = draft.trim();
          if (!q || busy) return;
          setDraft("");
          void ask(q);
        }}
      >
        <div className="flex items-center gap-2">
          <input
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="send"
            aria-label={a.inputLabel}
            placeholder={a.placeholder}
            className="h-11 min-w-0 flex-1 rounded-full bg-cream px-4 text-base ring-1 ring-ink/10 outline-none placeholder:text-muted focus:ring-2 focus:ring-leaf"
          />
          <button type="submit" disabled={!draft.trim() || busy} aria-label={a.send} className="grid size-11 shrink-0 place-items-center rounded-full bg-chili text-white transition-colors hover:bg-chili-deep disabled:bg-ink/10 disabled:text-ink/45">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[0.75rem] text-muted">{a.privacy}</p>
      </form>
    </section>
  );
}

function StoreCard({ store, km, onFollow }: { store: StoreLite; km?: number; onFollow: () => void }) {
  const { t, lang } = useI18n();
  const a = t.assistant;
  const state = openState(store, new Date(), lang);
  const action = "inline-flex min-h-10 items-center rounded-full px-3.5 text-[0.82rem] font-semibold ring-1 ring-forest/25 text-forest transition-colors hover:bg-forest hover:text-cream";
  return (
    <li className="rounded-2xl bg-white p-3.5 ring-1 ring-ink/[0.07]">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-display text-lg leading-tight text-forest">{store.name}</span>
        {km !== undefined && <span className="shrink-0 text-xs font-semibold text-muted">{formatKm(km)}</span>}
      </p>
      <p className="mt-0.5 text-sm text-ink-soft">
        {store.street}, {store.locality}
      </p>
      <p className="mt-1.5 text-sm">
        <span className={`mr-1.5 inline-block size-2 rounded-full ${state.open ? "bg-leaf-bright" : "bg-chili"}`} aria-hidden />
        <span className="font-semibold">{state.label}</span> <span className="text-muted">({formatHours(store, lang)})</span>
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <a href={telHref(store.phone)} aria-label={`${a.call} ${store.name}, ${store.phone}`} className={action}>
          {store.phone}
        </a>
        <a href={directions(store)} target="_blank" rel="noopener noreferrer" aria-label={`${a.directions}: ${store.name}`} className={action}>
          {a.directions}
        </a>
        <Link href={`/storefinder/${store.slug}`} onClick={onFollow} aria-label={`${a.details}: ${store.name}`} className={action}>
          {a.details}
        </Link>
      </div>
    </li>
  );
}
