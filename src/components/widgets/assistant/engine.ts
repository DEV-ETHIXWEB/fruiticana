import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { dayMonth, vancouverNow } from "@/i18n/dates";
import { cityPath } from "@/lib/cities";
import type { AssistantData, AssistantStore, FlyerRegion, Special } from "@/lib/content/types";
import { distanceKm, POSTAL_FULL_RE } from "@/lib/geo";
import { formatHours, formatTime, openState } from "@/lib/hours";
import { agencyCredit, telHref } from "@/lib/site";
import { almost, ASKED, content, mentions, normalize, read, respell, stem, WORDS, type Topic } from "./language";
import { amount, findSpecials, isProductWord, productWords } from "./prices";

/*
 * The website assistant's answers. No AI service and no account behind it: each question is
 * read the way shoppers write (slang, typos, romanised Punjabi), matched to a topic, product,
 * store or passage of the site, and answered with what the team last published. It remembers
 * the conversation, so "what about Calgary?" and "their number?" work. Anything it does not
 * recognise gets an honest "I don't know" and a way to reach a person, never a guess. Runs
 * entirely in the browser.
 */

export type Chip = { label: string; ask?: string; action?: "locate" };
export type Reply = {
  text: string;
  /** what was understood, for anonymous usage counts (never the question itself) */
  topic: string;
  stores?: { store: AssistantStore; km?: number }[];
  /** a small list: products with prices, events with dates, open positions */
  items?: { name: string; note?: string }[];
  links?: { label: string; href: string }[];
  chips?: Chip[];
  /** a full postal code to place on the map before answering */
  postal?: string;
};
/** What the conversation has been about so far. */
export type Memory = { turn: number; topic?: string; stores: string[]; rest: Special[]; /** the product question prices were last given for */ wanted?: string };
export type Context = { t: Dictionary; lang: Locale; data: AssistantData; now: Date; memory: Memory };

export const newMemory = (): Memory => ({ turn: 0, stores: [], rest: [] });

/** Words in store and street names that say nothing about which store is meant. */
const GENERIC = new Set("road rd highway hwy boulevard blvd avenue ave street st drive dr crescent cir circle unit way north south east west ne nw se sw new port country the and of fruiticana".split(" "));
/** Said to the assistant, not asked of it: "hello sir", "thanks bro". */
const FRIENDLY = new Set("ji bro bruh bhai bhaji paaji paji veere veerji dude man buddy friend there you very so much sir madam maam everyone all bot again ਜੀ ਵੀਰ ਭਾਜੀ".split(" "));
const PAGE = 6;

const retail = (d: AssistantData) => d.stores.filter((s) => !s.isHeadOffice);
const placeName = (t: Dictionary, locality: string) => t.places[locality as keyof typeof t.places] ?? locality;

/** Stores the question names, by city, neighbourhood or street. Best matches only. */
export function matchStores(query: string, stores: AssistantStore[]) {
  // Gurmukhi city names are understood on the English site too
  const places = getDictionary("pa").places as Record<string, string>;
  const q = normalize(query);
  const words = q.split(" ");
  const said = (word: string) => words.some((w) => almost(w, word));
  const scored = stores
    .filter((s) => !s.isHeadOffice)
    .map((store) => {
      const city = normalize(store.locality);
      const local = places[store.locality];
      const cityHit = (local && q.includes(local)) || city.split(" ").every(said);
      const useful = (text: string) => normalize(text).split(" ").filter((w) => w && !GENERIC.has(w) && !city.split(" ").includes(w));
      const name = normalize(store.name);
      // street numbers in a name ("Newton (72nd Ave)") only count next to another match
      const nameWords = useful(store.name);
      const nameHits = nameWords.filter((w) => !/^\d/.test(w) && said(w)).length;
      const phrase = name !== city && ` ${q} `.includes(` ${name} `);
      const streetHits = useful(store.street).filter((w) => /^\p{L}{4,}$/u.test(w) && said(w)).length;
      const base = (cityHit ? 1 : 0) + nameHits * 2 + (phrase ? 3 : 0) + (nameHits ? 0 : streetHits);
      const numbers = base ? nameWords.filter((w) => /^\d/.test(w) && words.includes(w)).length : 0;
      return { store, nameHits, score: base + numbers };
    })
    .filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  // "Fleetwood" names one store exactly and is part of another's name: show both, exact one first
  return scored.filter((x) => x.score === top.score || (top.nameHits > 0 && !/\d/.test(q) && x.nameHits === top.nameHits)).map((x) => x.store);
}

export const nearestTo = (at: { lat: number; lng: number }, stores: AssistantStore[], n = 3) =>
  stores
    .filter((s) => !s.isHeadOffice)
    .map((store) => ({ store, km: distanceKm(at, store) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);

export const starterChips = (t: Dictionary): Chip[] => {
  const c = t.assistant.chips;
  return [c.specials, c.nearest, c.open, c.party, c.jobs, c.person].map((label) => ({ label }));
};

/** Cities by number of stores, as one-tap answers to "which city are you in?" */
const cityChips = ({ t, data }: Context): Chip[] => {
  const count = new Map<string, number>();
  for (const s of retail(data)) count.set(s.locality, (count.get(s.locality) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([city]) => ({ label: placeName(t, city), ask: city }));
};

function storeReply(found: AssistantStore[], { t }: Context): Reply {
  const a = t.assistant;
  const cities = new Set(found.map((s) => s.locality));
  const locality = found[0].locality;
  const city = placeName(t, locality);
  const shown = found.slice(0, 3).map((store) => ({ store }));
  if (found.length <= 3) return { topic: "store", text: a.storesFound(found.length), stores: shown };
  return cities.size === 1
    ? { topic: "city", text: a.cityStores(found.length, city), stores: shown, links: [{ label: a.seeAll(found.length, city), href: cityPath(locality) }], chips: [{ label: a.chips.nearest }] }
    : { topic: "store", text: a.storesFound(found.length), stores: shown, links: [{ label: t.stores.allLocations, href: "/storefinder" }] };
}

/** Today in Vancouver as YYYY-MM-DD, the form every date in the content is kept in. */
const pacificDay = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** "at 8 pm", "10:30 am", "midnight" as minutes past midnight. */
function clockIn(question: string) {
  const q = question.toLowerCase();
  if (/\bmidnight\b/.test(q)) return 0;
  if (/\bnoon\b/.test(q)) return 720;
  const m = q.match(/\b(\d{1,2})(?::(\d\d))?\s*(a\.?m|p\.?m)\b/);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return null;
  return (Number(m[1]) % 12) * 60 + Number(m[2] ?? 0) + (m[3].startsWith("p") ? 720 : 0);
}
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/* ---------------- Weekly specials ---------------- */

type Flyer = AssistantData["flyers"][number];

/** The flyer for a region (or the first one), and whether its prices hold today. */
function flyerFor({ data, now }: Context, region?: FlyerRegion) {
  const flyer = region ? data.flyers.find((f) => f.region === region) : data.flyers[0];
  if (!flyer) return null;
  const today = pacificDay(now);
  const when = !flyer.validFrom || !flyer.validTo ? "latest" : flyer.validTo < today ? "old" : flyer.validFrom > today ? "soon" : "now";
  return { flyer, when } as const;
}

const flyerDates = (f: Flyer, { t, lang }: Context) => (f.validFrom && f.validTo ? t.assistant.range(dayMonth(f.validFrom, lang), dayMonth(f.validTo, lang)) : "");
const flyerLink = (f: Flyer, { t, data }: Context) => ({ label: data.flyers.length > 1 ? t.assistant.flyerFor(f.label) : t.assistant.seeSpecials, href: data.flyers.length > 1 ? `/flyers?region=${f.region}` : "/flyers" });

function listSpecials(list: Special[], found: NonNullable<ReturnType<typeof flyerFor>>, ctx: Context, lead?: string): { reply: Reply; rest: Special[] } {
  const a = ctx.t.assistant;
  const { flyer, when } = found;
  const dates = flyerDates(flyer, ctx);
  const nameOf = (s: Special) => (ctx.lang === "pa" && s.pa) || s.name;
  const base = { topic: "price", links: [flyerLink(flyer, ctx)] };
  if (list.length === 1 && !lead && (when === "now" || when === "old")) {
    return { reply: { ...base, text: (when === "now" ? a.priceNow : a.priceOld)(nameOf(list[0]), list[0].price, dates) }, rest: [] };
  }
  const intro = when === "now" ? (list === flyer.specials ? a.topNow(list.length, dates) : a.itemsNow(dates)) : when === "old" ? a.itemsOld(dates) : when === "soon" ? a.itemsSoon(dates) : a.itemsLatest;
  const rest = list.slice(PAGE);
  return {
    reply: { ...base, text: lead ? intro.replace(/:$/, `, ${lead}:`) : intro, items: list.slice(0, PAGE).map((s) => ({ name: nameOf(s), note: s.price })), ...(rest.length && { chips: [{ label: a.moreItems }] }) },
    rest,
  };
}

/* ---------------- Search across the site's own pages ---------------- */

/** The passage of the site that answers the question best, only when it is clearly about it. */
export function searchPassages(q: string, passages: AssistantData["passages"], href?: string, share = 0.6) {
  const asked = [...new Set(content(q).map(stem))].filter((w) => w.length > 2 || /[^a-z\d]/.test(w));
  if (!asked.length) return null;
  const docs = passages.map((p) => ({ p, words: new Set(normalize(`${p.title} ${p.text}`).split(" ").map(stem)), title: new Set(normalize(p.title).split(" ").map(stem)) }));
  const rarity = new Map(asked.map((w) => [w, Math.log(1 + docs.length / (1 + docs.filter((d) => d.words.has(w)).length))]));
  const total = [...rarity.values()].reduce((n, x) => n + x, 0);
  const best = docs
    .filter((d) => !href || d.p.href === href)
    .map((d) => {
      const hits = asked.filter((w) => d.words.has(w));
      const weight = hits.reduce((n, w) => n + rarity.get(w)!, 0);
      return { p: d.p, hits: hits.length, share: weight / total, score: weight + hits.filter((w) => d.title.has(w)).length };
    })
    .sort((x, y) => y.score - x.score)[0];
  // on a page already known to be the subject one real match will do; elsewhere most of the question must be there
  if (!best || (href ? best.hits < 1 : best.share < share || best.hits < Math.min(2, asked.length))) return null;
  // the sentence that carries the match, and the one after it
  const sentences = best.p.text.split(/(?<=[.!?।])\s+(?=[^a-z])/);
  const weigh = (s: string) => { const w = new Set(normalize(s).split(" ").map(stem)); return asked.filter((x) => w.has(x)).length; };
  const at = sentences.reduce((top, s, i) => (weigh(s) > weigh(sentences[top]) ? i : top), 0);
  return { ...best.p, text: sentences.slice(at, at + 2).join(" ") };
}

/* ---------------- One question ---------------- */

const cycle = (list: readonly string[], turn: number) => list[turn % list.length];

type Answer = { reply: Reply; stores?: AssistantStore[]; rest?: Special[]; topic?: string; wanted?: string };

function understand(question: string, q: string, ctx: Context): Answer {
  const { t, lang, data, now, memory } = ctx;
  const a = t.assistant;
  const c = a.chips;
  const { contact } = data;
  const says = (topic: Topic) => mentions(q, WORDS[topic]);
  /** the whole message is this and nothing more: "ok", "yes please" */
  const bareQ = q.split(" ").filter((w) => !FRIENDLY.has(w)).join(" ");
  const only = (topic: Topic) => {
    const list: readonly string[] = WORDS[topic];
    return list.includes(q) || (bareQ !== "" && (list.includes(bareQ) || bareQ.split(" ").every((w) => list.includes(w))));
  };
  const link = (label: string, href: string) => ({ label, href });
  const plain = (topic: string, text: string, extra: Partial<Reply> = {}): Answer => ({ reply: { topic, text, ...extra } });
  const shops = retail(data);
  const office = data.stores.find((s) => s.isHeadOffice);
  const callOffice = link(`${a.call} ${contact.phone}`, telHref(contact.phone));
  const writeUs = link(a.contactForm, "/contact");
  const recalled = memory.stores.flatMap((slug) => data.stores.find((s) => s.slug === slug) ?? []);

  // The suggested questions, in either language, go straight to their answer.
  const chip = (Object.keys(c) as (keyof typeof c)[]).find((k) => normalize(c[k]) === normalize(question));

  // A postal code is unambiguous, whatever is written around it.
  const postal = question.match(/\b[a-z]\d[a-z][\s-]?\d[a-z]\d\b/i)?.[0].replace("-", " ");
  if (postal && POSTAL_FULL_RE.test(postal)) return { reply: { topic: "postal", text: "", postal: postal.toUpperCase() } };
  const area = question.trim().match(/^[a-z]\d[a-z]$/i)?.[0].toUpperCase();
  if (area) {
    const inArea = shops.filter((s) => s.postalCode?.toUpperCase().startsWith(area));
    return inArea.length ? { reply: storeReply(inArea, ctx), stores: inArea } : plain("postal", a.noStoreNear, { chips: [{ label: c.useLocation, action: "locate" }] });
  }

  if (says("urgent")) return plain("urgent", a.urgent, { links: [link(a.call911, "tel:911"), link(a.call988, "tel:988")] });

  const person = plain("person", `${a.person(contact.phone, contact.email)}${office ? ` ${a.officeHours(formatHours(office, lang))}` : ""}`, { links: [callOffice, writeUs] });
  const askWhere = plain("nearest", a.askLocation, { chips: [{ label: c.useLocation, action: "locate" }, ...cityChips(ctx)] });
  if (chip === "person" || says("office")) return person;
  if (chip === "nearest") return askWhere;
  if (normalize(question) === normalize(a.moreItems)) {
    if (!memory.rest.length) return plain("price", a.noMoreItems, { links: [link(a.seeSpecials, "/flyers")] });
    const [next, rest] = [memory.rest.slice(0, PAGE), memory.rest.slice(PAGE)];
    return { reply: { topic: "price", text: a.moreItems + ":", items: next.map((s) => ({ name: (lang === "pa" && s.pa) || s.name, note: s.price })), links: [link(a.seeSpecials, "/flyers")], ...(rest.length && { chips: [{ label: a.moreItems }] }) }, rest };
  }

  // Small talk, when that is all the message is
  if (says("howAreYou") && content(q).length <= 3) return plain("hello", cycle(a.howAreYou, memory.turn), { chips: starterChips(t).slice(0, 3) });
  if (only("hello")) return plain("hello", cycle(a.hellos, memory.turn), { chips: starterChips(t) });
  if (only("bye")) return plain("bye", cycle(a.byes, memory.turn));
  if (only("no")) return plain("no", a.no);
  if (only("thanks") || (says("thanks") && content(q).length <= 2)) return plain("thanks", cycle(a.thanksList, memory.turn), { chips: starterChips(t).slice(0, 3) });
  if (only("okay")) return plain("okay", cycle(a.okays, memory.turn));
  if (only("yes")) return plain("yes", a.yes, { chips: starterChips(t).slice(0, 4) });

  const named = matchStores(q, data.stores);
  const products = findSpecials(q, data.flyers.flatMap((f) => f.specials));
  const namesProduct = products.items.length > 0 || isProductWord(q);
  const forStores = named.length ? named : recalled;

  if (agencyCredit && says("maker")) return plain("maker", a.maker, { links: [link("Ethixweb", "https://www.ethixweb.com")] });
  if (!named.length && !namesProduct && says("bot")) return plain("bot", a.bot, { links: [callOffice], chips: starterChips(t).slice(0, 3) });
  if (says("abuse") && !says("feedback")) return plain("sorry", a.sorry, { links: [callOffice, writeUs] });
  if (says("help") && content(q).length <= 2) return plain("help", a.help, { chips: starterChips(t) });
  if (says("jobs")) {
    const here = data.jobs.filter((j) => !named.length || !j.store || named.some((s) => normalize(j.store!).includes(normalize(s.name)) || normalize(j.store!).includes(normalize(s.locality))));
    const jobs = here.length ? here : data.jobs;
    return jobs.length
      ? plain("jobs", a.jobsOpen(jobs.length), { items: jobs.slice(0, PAGE).map((j) => ({ name: j.title, note: [j.store, t.careers.employmentType[j.type]].filter(Boolean).join(" · ") })), links: [link(a.seeJobs, "/employment")] })
      : plain("jobs", a.jobsNone, { links: [link(a.seeJobs, "/employment")] });
  }
  if (says("party")) return plain("party", a.party, { links: [writeUs, callOffice] });
  if (says("feedback")) return plain("feedback", a.feedback, { links: [writeUs, callOffice] });
  if (says("access")) return plain("access", a.access);
  if (says("privacy")) return plain("privacy", a.privacyInfo, { links: [link(a.seePrivacy, "/privacy")] });
  if (says("language")) return plain("language", a.language);
  if (says("clock")) {
    return plain("clock", a.clock(vancouverNow(now, lang)));
  }
  // named so closely that only one page can be meant ("the children's hospital donation")
  const exact = content(q).length > 2 ? searchPassages(q, data.passages, undefined, 0.8) : null;
  if (exact && (says("partner") || says("about"))) return plain("page", exact.text, { links: [link(a.readMore(exact.title), exact.href)] });
  if (says("partner")) return plain("partner", a.partner, { links: [writeUs, callOffice] });
  if (says("newsletter")) return plain("newsletter", a.newsletter, contact.whatsappUrl ? { links: [link(a.whatsapp, contact.whatsappUrl)] } : {});
  if (says("social")) return plain("social", a.social, { links: contact.socials });
  if (says("diet")) return plain("diet", a.diet, { links: [link(a.findStore, "/storefinder")], ...(forStores.length && { stores: forStores.slice(0, 1).map((store) => ({ store })) }) });
  if (says("payment")) return plain("payment", a.payment, { links: [link(a.findStore, "/storefinder")] });
  if (says("askStore")) return plain("askStore", a.askStore, forStores.length ? { stores: forStores.slice(0, 2).map((store) => ({ store })) } : { links: [link(a.findStore, "/storefinder")], chips: cityChips(ctx) });
  if (says("delivery"))
    return contact.delivery.length ? plain("delivery", a.delivery, { links: contact.delivery }) : plain("delivery", a.noDelivery, { links: [link(a.findStore, "/storefinder")], chips: cityChips(ctx) });

  /* ---- specials and prices ---- */
  const mango = says("mangoes") && !(products.items.length && content(q).map(stem).some((w) => ["pickle", "achar"].includes(w)));
  if (mango) {
    // a question about the fruit itself ("are mangoes healthy", "where do they come from") has its own passage
    const detail = searchPassages(q.replace(/\b(mango\w*|rajan|amb|aam)\b/g, " ").replace(/\b(come from|from where|where .*from|grown|imported)\b/, "harvested mexico farms ਮੈਕਸੀਕੋ").replace(/\b(healthy|good for)\b/, "health benefits").trim(), data.passages, "/mangoes");
    return plain("mangoes", detail?.text ?? a.mangoes, { links: [link(a.seeMangoes, "/mangoes")] });
  }

  const region = named[0]?.flyerRegion ?? recalled[0]?.flyerRegion;
  const found = flyerFor(ctx, region);
  const limit = q.match(/\b(?:under|below|less than|within|for)\s+(\d+)\b/) && question.match(/(?:under|below|less than|within|for)\s*\$?\s*(\d+(?:\.\d+)?)\s*(\$|dollar|buck|cad|¢|cent)?/i);
  const underPrice = limit && (question.includes("$") || limit[2] || says("specials") || says("stock")) ? Number(limit[1]) / (/¢|cent/i.test(limit[2] ?? "") ? 100 : 1) : null;
  const wantsList = says("specials") || underPrice !== null;
  const followsPrices = ["price", "specials", "stock"].includes(memory.topic ?? "");
  const priced = products.items.length > 0 || (namesProduct && (says("stock") || followsPrices || content(q).length <= 2));
  // "what about Calgary?" after a price asks for the same thing there; a bare "Surrey" asks for its stores
  if (wantsList || priced || (named.length > 0 && followsPrices && /\b(about|and|in|at|for|same)\b/.test(q) && content(q).length <= 3 && !mentions(q, ASKED.phone) && !mentions(q, ASKED.address) && !mentions(q, ASKED.hours))) {
    // prices differ by region: never quote one region's flyer to a shopper in another
    if (!found) {
      if (forStores.length && data.flyers.length) return { reply: { topic: "specials", text: a.noFlyer(placeName(t, forStores[0].locality)), stores: forStores.slice(0, 2).map((store) => ({ store })), links: [flyerLink(data.flyers[0], ctx)] }, stores: forStores };
      return plain("specials", a.specials, { links: [link(a.seeSpecials, "/flyers")] });
    }
    const all = found.flyer.specials;
    const near = named.length ? { stores: named.slice(0, 1).map((store) => ({ store })) } : {};
    const wanted = priced ? q : wantsList ? undefined : memory.wanted;
    const match = findSpecials(wanted ?? q, all);
    const send = (list: Special[], lead?: string): Answer => {
      const { reply, rest } = listSpecials(list, found, ctx, lead);
      return { reply: { ...reply, ...near }, rest, stores: named.length ? named : undefined, wanted };
    };
    if (underPrice !== null) {
      const fits = (match.items.length ? match.items : all).filter((s) => amount(s.price) <= underPrice).sort((x, y) => amount(x.price) - amount(y.price));
      return fits.length ? send(fits, a.cheapest) : plain("price", a.nothingUnder, { links: [flyerLink(found.flyer, ctx)] });
    }
    if (mentions(q, ["cheap*", "lowest", "least expensive", "sasta", "saste", "sasti", "ਸਸਤ"]) && all.length) return send([...(match.items.length ? match.items : all)].sort((x, y) => amount(x.price) - amount(y.price)), a.cheapest);
    if (match.items.length) return send(match.items);
    if (namesProduct || products.items.length) {
      const what = content(q).filter((w) => !named.some((s) => normalize(s.locality).includes(w) || normalize(s.name).includes(w)) && !(WORDS.stock as readonly string[]).includes(w)).join(" ");
      return { reply: { topic: "stock", text: a.notListed(what || question.trim()), links: [link(a.findStore, "/storefinder"), flyerLink(found.flyer, ctx)], ...(forStores.length && { stores: forStores.slice(0, 1).map((store) => ({ store })) }) } };
    }
    return all.length ? send(all) : plain("specials", a.specials, { links: [link(a.seeSpecials, "/flyers")] });
  }

  /* ---- what is on ---- */
  const today = pacificDay(now);
  const events = data.events.filter((e) => pacificDay(new Date(e.end ?? e.start)) >= today);
  const promo = data.promos.find((p) => (!p.startsOn || p.startsOn <= today) && (!p.endsOn || p.endsOn >= today));
  const eventItems = events.slice(0, 4).map((e) => ({ name: e.title, note: [dayMonth(e.start, lang), e.location].filter(Boolean).join(" · ") }));
  const promoText = promo && `${promo.kicker} (${promo.dates}): ${promo.body}`;
  if (says("week") && !named.length) {
    const highlights = data.highlights.filter((h) => (!h.endsOn || h.endsOn >= today) && h.href !== "/flyers").slice(0, 3);
    const lines = [contact.announcement, promoText].filter(Boolean) as string[];
    if (eventItems.length) lines.push(`${a.eventsOpen} ${eventItems.map((e) => `${e.name} (${e.note})`).join(", ")}`);
    const specials = found?.flyer.specials.length ? listSpecials(found.flyer.specials, found, ctx) : null;
    lines.push(specials?.reply.text ?? a.specials);
    return {
      reply: { topic: "week", text: lines.join("\n\n"), items: specials?.reply.items, chips: specials?.reply.chips, links: [link(a.seeSpecials, "/flyers"), ...(eventItems.length ? [link(a.seeEvents, "/events")] : []), ...highlights.map((h) => link(h.label, h.href))] },
      rest: specials?.rest,
    };
  }
  if (says("events")) {
    const past = !promo && data.promos.find((p) => p.endsOn && p.endsOn < today && content(q).some((w) => w.length > 3 && normalize(`${p.id} ${p.kicker}`).includes(w)));
    const lines = [promoText, past && a.promoOver(past.kicker, past.dates), eventItems.length ? a.eventsOpen : !promoText && a.eventsNone].filter(Boolean) as string[];
    return plain("events", lines.join("\n\n"), { items: eventItems.length ? eventItems : undefined, links: [link(a.seeEvents, "/events"), ...(promo ? [link(promo.ctaLabel, promo.ctaHref)] : [])] });
  }

  if (says("about")) {
    const ceo = mentions(q, ["who owns", "owner", "ceo", "president", "tony singh", "ਮਾਲਕ"]);
    return plain("about", `${ceo ? `${a.ceo(contact.presidentName, contact.presidentTitle)} ` : ""}${a.about(contact.founded, shops.length)}`, { links: [link(a.seeStory, "/our-company")] });
  }

  /* ---- stores ---- */
  const wants = { phone: mentions(q, ASKED.phone), address: mentions(q, ASKED.address), hours: mentions(q, ASKED.hours) || clockIn(question) !== null };
  // "their number?", "is it open on Sunday?": the store we were just talking about
  const points = mentions(q, ["they", "them", "their", "it", "its", "that", "this", "there", "that one", "first one", "same", "ohna*", "usda", "ਉਹ", "ਉਸ", "ਉਹਨਾਂ"]) || q.split(" ").length <= 4;
  const elsewhere = mentions(q, ["near*", "closest", "stores", "all", "which", "me", "your", "you", "ਨੇੜ", "ਕਿਹੜੇ"]);
  const about = named.length ? named : recalled.length && points && !elsewhere && chip !== "open" && (wants.phone || wants.address || wants.hours) ? recalled : [];
  if (about.length) {
    // carry the last question over to a newly named place: "Richmond hours" then "and Calgary?"
    const carried = named.length && !wants.phone && !wants.address && !wants.hours && content(q).length <= 3 ? memory.topic : undefined;
    const phone = wants.phone || carried === "store-phone";
    const address = wants.address || carried === "store-address";
    const hours = wants.hours || carried === "store-hours";
    const holiday = says("holidays") ? ` ${a.holidayNote}` : "";
    if (about.length === 1) {
      const [s] = about;
      const daily = formatHours(s, lang);
      const at = clockIn(question);
      const day = mentions(q, ["tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "weekend*", "every day", "ਕੱਲ੍ਹ", "ਐਤਵਾਰ", "ਸ਼ਨੀਵਾਰ"]) || Boolean(holiday);
      const lines = [
        hours && (at !== null
          ? a.storeAt(s.name, formatTime(`${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`, lang), at >= minutesOf(s.opens) && at < minutesOf(s.closes), daily)
          : day ? a.storeDaily(s.name, daily) : a.storeNow(s.name, openState(s, now, lang).label, daily)),
        phone && a.storePhone(s.name, s.phone),
        address && a.storeAddress(s.name, `${s.street}, ${s.locality}, ${s.province}${s.postalCode ? ` ${s.postalCode}` : ""}`),
      ].filter(Boolean) as string[];
      return { reply: { topic: "store", text: (lines.join(" ") || a.storesFound(1)) + holiday, stores: [{ store: s }] }, stores: about, topic: hours ? "store-hours" : phone ? "store-phone" : address ? "store-address" : "store" };
    }
    const reply = storeReply(about, ctx);
    return { reply: { ...reply, text: `${holiday} ${reply.text}`.trim() }, stores: about, topic: hours ? "store-hours" : phone ? "store-phone" : address ? "store-address" : "store" };
  }

  if (says("holidays")) return plain("holidays", a.holidays, { chips: cityChips(ctx) });
  if (says("indican") || mentions(q, ["spice*", "masala*", "ਮਸਾਲ"])) {
    const detail = searchPassages(q.replace(/\b(indican|spice\w*|masala\w*)\b/g, " ").trim(), data.passages, "/indican");
    return plain("indican", detail ? `${a.indican} ${detail.text}` : a.indican, { links: [link(a.seeIndican, "/indican")] });
  }

  // The site's own words, when a page speaks to most of the question
  const passage = searchPassages(q, data.passages);
  if (passage && content(q).length > 1) return plain("page", passage.text, { links: [link(a.readMore(passage.title), passage.href)] });

  // "how much is paneer": something to buy that no list mentions
  if ((says("stock") || (followsPrices && /\b(about|and|or)\b/.test(q))) && !says("hours") && !says("near") && !says("person") && found) {
    const what = content(q).filter((w) => !(WORDS.stock as readonly string[]).includes(w) && !/^\d+$/.test(w));
    if (what.length && what.length <= 3) return plain("stock", a.notListed(what.join(" ")), { links: [link(a.findStore, "/storefinder"), flyerLink(found.flyer, ctx)] });
    if (!what.length && all(q)) return listAll(found, ctx);
  }

  if (says("near") && !(says("hours") && chip === "open")) return askWhere;
  if (chip === "open" || says("hours")) {
    const count = new Map<string, AssistantStore[]>();
    for (const s of shops) count.set(`${s.opens}-${s.closes}`, [...(count.get(`${s.opens}-${s.closes}`) ?? []), s]);
    const usual = [...count.values()].sort((x, y) => y.length - x.length)[0][0];
    const open = shops.filter((s) => openState(s, now, lang).open).length;
    return { reply: { topic: "hours", text: a.hours(formatHours(usual, lang), open, shops.length), chips: [{ label: c.nearest }, ...cityChips(ctx)] }, topic: "store-hours" };
  }
  if (says("person")) return person;
  if (passage) return plain("page", passage.text, { links: [link(a.readMore(passage.title), passage.href)] });
  if (says("thanks")) return plain("thanks", cycle(a.thanksList, memory.turn), { chips: starterChips(t).slice(0, 3) });
  if (says("bye")) return plain("bye", cycle(a.byes, memory.turn));
  if (says("hello") && !content(q).filter((w) => !mentions(w, WORDS.hello)).length) return plain("hello", cycle(a.hellos, memory.turn), { chips: starterChips(t) });
  return plain("unknown", cycle(a.unknowns, memory.turn), { links: [callOffice, writeUs], chips: starterChips(t).slice(0, 3) });
}

/** "what are your prices" with nothing named: the whole list */
const all = (q: string) => mentions(q, ["price*", "rate", "rates", "how much", "cost*", "ਕੀਮਤ", "ਭਾਅ", "ਰੇਟ"]);
const listAll = (found: NonNullable<ReturnType<typeof flyerFor>>, ctx: Context): Answer =>
  found.flyer.specials.length ? listSpecials(found.flyer.specials, found, ctx) : { reply: { topic: "specials", text: ctx.t.assistant.specials, links: [flyerLink(found.flyer, ctx)] } };

/** Topics that make sense as one half of a two-part question. */
const WEAK = new Set(["unknown", "hello", "okay", "yes", "no", "thanks", "bye", "page", "stock"]);

/** Reads one message, which may hold two questions, and returns the answers plus what to remember. */
export function converse(question: string, ctx: Context): { replies: Reply[]; memory: Memory } {
  const fine = new Set(ctx.data.passages.flatMap((p) => normalize(p.text).split(" ")));
  const respelled = (q: string) => respell(q, productWords(ctx.data), fine);
  const one = (text: string, memory: Memory): Answer => {
    const q = read(text);
    const c = { ...ctx, memory };
    const first = understand(text, q, c);
    if (first.reply.topic !== "unknown" && first.reply.topic !== "stock") return first;
    // nothing matched: read it again with slips of the keyboard corrected
    const fixed = respelled(q);
    if (fixed === q) return first;
    const second = understand(text, fixed, c);
    return second.reply.topic === "unknown" ? first : second;
  };
  const next = (m: Memory, r: Answer): Memory => ({
    turn: m.turn + 1,
    topic: r.topic ?? r.reply.topic,
    stores: r.stores ? r.stores.slice(0, 3).map((s) => s.slug) : m.stores,
    rest: r.rest ?? m.rest,
    wanted: r.rest ? r.wanted : m.wanted,
  });

  const parts = question.split(/[?!\n]+|\.\s|,?\s+(?:and|also|plus|aur|te|ਅਤੇ|ਤੇ)\s+/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 2 || parts.length === 3) {
    let memory = ctx.memory;
    const answers = parts.map((p) => {
      const r = one(p, memory);
      if (!WEAK.has(r.reply.topic)) memory = next(memory, r);
      return r;
    });
    const useful = answers.filter((r) => !WEAK.has(r.reply.topic) && !r.reply.postal);
    if (useful.length > 1 && useful.length >= parts.length - 1 && new Set(useful.map((r) => r.reply.topic)).size === useful.length) return { replies: useful.map((r) => r.reply), memory };
  }

  const r = one(question, ctx.memory);
  // "hi, how much is okra?" deserves a hello back
  const first = read(question).split(" ")[0];
  const greets = ctx.memory.turn === 0 && !WEAK.has(r.reply.topic) && r.reply.text && (WORDS.hello as readonly string[]).includes(first) && r.reply.topic !== "urgent";
  return { replies: [greets ? { ...r.reply, text: ctx.t.assistant.helloFirst + r.reply.text } : r.reply], memory: next(ctx.memory, r) };
}
