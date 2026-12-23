import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { cityPath } from "@/lib/cities";
import type { Store } from "@/lib/content/types";
import { distanceKm, POSTAL_FULL_RE } from "@/lib/geo";
import { formatHours, openState } from "@/lib/hours";
import { telHref } from "@/lib/site";

/*
 * The website assistant's answers. No AI service and no account behind it: each question is
 * matched to a topic or to stores from the live store list, and answered with facts the site
 * already holds. Anything it does not recognise gets an honest "I don't know" and a way to
 * reach a person, never a guess. Runs entirely in the browser.
 */

export type StoreLite = Pick<Store, "slug" | "name" | "street" | "locality" | "province" | "postalCode" | "phone" | "lat" | "lng" | "opens" | "closes" | "isHeadOffice">;
export type Contact = { phone: string; email: string; founded: number; delivery: { label: string; href: string }[] };
export type Chip = { label: string; ask?: string; action?: "locate" };
export type Reply = {
  text: string;
  /** what was understood, for anonymous usage counts (never the question itself) */
  topic: string;
  stores?: { store: StoreLite; km?: number }[];
  links?: { label: string; href: string }[];
  chips?: Chip[];
  /** a full postal code to place on the map before answering */
  postal?: string;
};
export type Context = { t: Dictionary; lang: Locale; stores: StoreLite[]; contact: Contact; now: Date };

/** Lower case, accents and punctuation gone, "72nd" as "72"; Gurmukhi vowel signs are kept. */
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d+)(st|nd|rd|th)\b/g, "$1")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

/** Any of the phrases: whole words, or a word start when the phrase ends in "*". Gurmukhi matches anywhere. */
const mentions = (q: string, phrases: string[]) =>
  phrases.some((p) => (/[\u0A00-\u0A7F]/.test(p) ? q.includes(p) : p.endsWith("*") ? ` ${q}`.includes(` ${p.slice(0, -1)}`) : ` ${q} `.includes(` ${p} `)));

/* English, everyday romanised Punjabi, and Gurmukhi. */
const WORDS = {
  hello: ["hi", "hello", "hey", "sat sri akal", "ssa", "namaste", "good morning", "good afternoon", "good evening", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ", "ਹੈਲੋ"],
  thanks: ["thanks", "thank you", "thank u", "thx", "shukriya", "dhanwad", "dhanvaad", "ਧੰਨਵਾਦ", "ਸ਼ੁਕਰੀਆ"],
  jobs: ["job*", "career*", "hiring", "employment", "vacanc*", "resume", "work for you", "work at fruiticana", "work here", "apply*", "naukri", "nokri", "ਨੌਕਰੀ", "ਅਸਾਮੀ"],
  party: ["party", "parties", "bulk", "wholesale", "catering", "cater", "wedding*", "large order", "big order", "ਪਾਰਟੀ", "ਥੋਕ", "ਵਿਆਹ"],
  feedback: ["complain*", "feedback", "refund*", "return*", "rotten", "spoiled", "expired", "rude", "bad experience", "bad service", "overcharged", "ਸ਼ਿਕਾਇਤ", "ਵਾਪਸ"],
  mangoes: ["mango*", "amb", "aam", "rajan", "ਅੰਬ"],
  delivery: ["deliver*", "instacart", "uber*", "doordash", "skip", "online order*", "order online", "shop online", "ਡਿਲੀਵਰੀ"],
  holidays: ["holiday*", "christmas", "xmas", "boxing day", "new year*", "easter", "good friday", "canada day", "thanksgiving", "labour day", "family day", "stat", "ਛੁੱਟੀ"],
  specials: ["special*", "flyer*", "flier*", "deal", "deals", "sale", "sales", "offer*", "discount*", "coupon*", "ਸਪੈਸ਼ਲ", "ਫਲਾਇਰ", "ਸੇਲ", "ਛੋਟ"],
  indican: ["indican", "spice*", "masala*", "ਮਸਾਲ"],
  stock: ["price*", "cost*", "how much", "stock", "available", "availability", "do you have", "do you sell", "do you carry", "got any", "kinne da", "ਕੀਮਤ", "ਭਾਅ", "ਮਿਲਦਾ", "ਮਿਲਦੇ"],
  events: ["event*", "giveaway*", "contest*", "diwali", "vaisakhi", "ਸਮਾਗਮ", "ਦੀਵਾਲੀ", "ਵਿਸਾਖੀ"],
  about: ["about fruiticana", "about you", "about us", "history", "founded", "who owns", "owner", "started", "how many stores", "tony singh", "ਇਤਿਹਾਸ", "ਮਾਲਕ", "ਕਿੰਨੇ ਸਟੋਰ"],
  person: ["person", "human", "agent", "someone", "representative", "contact*", "call", "phone", "email*", "number", "head office", "headquarter*", "customer service", "talk", "speak", "ਗੱਲ ਕਰ", "ਫ਼ੋਨ", "ਫੋਨ", "ਸੰਪਰਕ", "ਈਮੇਲ", "ਦਫ਼ਤਰ"],
  office: ["head office", "headquarter*", "ਮੁੱਖ ਦਫ਼ਤਰ"],
  near: ["near*", "closest", "close to me", "close by", "around me", "location*", "locator", "address*", "directions", "find a store", "where", "nede", "nerhe", "kithe", "ਨੇੜ", "ਕਿੱਥੇ", "ਲੋਕੇਸ਼ਨ", "ਪਤਾ"],
  hours: ["open", "opens", "opening", "close", "closed", "closes", "closing", "hour*", "time", "timing*", "today", "tonight", "sunday", "khulla", "khula", "band", "ਖੁੱਲ੍ਹ", "ਬੰਦ", "ਸਮਾਂ", "ਵਜੇ"],
} as const satisfies Record<string, string[]>;

/** Words in store and street names that say nothing about which store is meant. */
const GENERIC = new Set("road rd highway hwy boulevard blvd avenue ave street st drive dr crescent cir circle unit way north south east west ne nw se sw new port country the and of fruiticana".split(" "));

/**
 * One typing slip apart: a letter missed or doubled ("surey") in words of five letters or more,
 * a letter wrong or two swapped ("calgery", "abbotsfrod") from six, so "write" is not "White".
 */
function almost(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const [ra, rb] = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  if (!ra || !rb) return ra.length + rb.length === 1;
  return a.length > 5 && ((ra.length === 1 && rb.length === 1) || (ra.length === 2 && rb === ra[1] + ra[0]));
}

/** Stores the question names, by city, neighbourhood or street. Best matches only. */
export function matchStores(query: string, stores: StoreLite[]) {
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

export const nearestTo = (at: { lat: number; lng: number }, stores: StoreLite[], n = 3) =>
  stores
    .filter((s) => !s.isHeadOffice)
    .map((store) => ({ store, km: distanceKm(at, store) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);

export const starterChips = (t: Dictionary): Chip[] => {
  const c = t.assistant.chips;
  return [c.nearest, c.open, c.specials, c.party, c.jobs, c.person].map((label) => ({ label }));
};

/** Cities by number of stores, as one-tap answers to "which city are you in?" */
const cityChips = ({ t, stores }: Context): Chip[] => {
  const count = new Map<string, number>();
  for (const s of stores) if (!s.isHeadOffice) count.set(s.locality, (count.get(s.locality) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([city]) => ({ label: t.places[city as keyof typeof t.places] ?? city, ask: city }));
};

function storeReply(found: StoreLite[], { t }: Context): Reply {
  const a = t.assistant;
  const cities = new Set(found.map((s) => s.locality));
  const locality = found[0].locality;
  const city = t.places[locality as keyof typeof t.places] ?? locality;
  const shown = found.slice(0, 3).map((store) => ({ store }));
  if (found.length <= 3) return { topic: "store", text: a.storesFound(found.length), stores: shown };
  return cities.size === 1
    ? { topic: "city", text: a.cityStores(found.length, city), stores: shown, links: [{ label: a.seeAll(found.length, city), href: cityPath(locality) }], chips: [{ label: a.chips.nearest }] }
    : { topic: "store", text: a.storesFound(found.length), stores: shown, links: [{ label: t.stores.allLocations, href: "/storefinder" }] };
}

const personLinks = ({ t, contact }: Context) => [
  { label: `${t.assistant.call} ${contact.phone}`, href: telHref(contact.phone) },
  { label: t.assistant.contactForm, href: "/contact" },
];

export function answer(question: string, ctx: Context): Reply {
  const { t, lang, stores, contact, now } = ctx;
  const a = t.assistant;
  const c = a.chips;
  const q = normalize(question);
  const says = (topic: keyof typeof WORDS) => mentions(q, WORDS[topic]);
  const link = (label: string, href: string) => ({ label, href });
  const office = stores.find((s) => s.isHeadOffice);

  // The suggested questions, in either language, go straight to their answer.
  const chip = (Object.keys(c) as (keyof typeof c)[]).find((k) => normalize(c[k]) === q);

  // A postal code is unambiguous, whatever is written around it.
  const postal = question.match(/\b[a-z]\d[a-z][\s-]?\d[a-z]\d\b/i)?.[0].replace("-", " ");
  if (postal && POSTAL_FULL_RE.test(postal)) return { topic: "postal", text: "", postal: postal.toUpperCase() };
  const area = question.trim().match(/^[a-z]\d[a-z]$/i)?.[0].toUpperCase();
  if (area) {
    const inArea = stores.filter((s) => !s.isHeadOffice && s.postalCode?.toUpperCase().startsWith(area));
    return inArea.length ? storeReply(inArea, ctx) : { topic: "postal", text: a.noStoreNear, chips: [{ label: c.useLocation, action: "locate" }] };
  }

  const person: Reply = {
    topic: "person",
    text: `${a.person(contact.phone, contact.email)}${office ? ` ${a.officeHours(formatHours(office, lang))}` : ""}`,
    links: personLinks(ctx),
  };
  const askWhere: Reply = { topic: "nearest", text: a.askLocation, chips: [{ label: c.useLocation, action: "locate" }, ...cityChips(ctx)] };

  if (chip === "person" || says("office")) return person;
  if (chip === "nearest") return askWhere;
  if (says("jobs")) return { topic: "jobs", text: a.jobs, links: [link(a.seeJobs, "/employment")] };
  if (says("party")) return { topic: "party", text: a.party, links: personLinks(ctx).reverse() };
  if (says("feedback")) return { topic: "feedback", text: a.feedback, links: personLinks(ctx).reverse() };
  if (says("mangoes")) return { topic: "mangoes", text: a.mangoes, links: [link(a.seeMangoes, "/mangoes")] };
  if (says("delivery"))
    return contact.delivery.length
      ? { topic: "delivery", text: a.delivery, links: contact.delivery }
      : { topic: "delivery", text: a.noDelivery, links: [link(a.findStore, "/storefinder")], chips: cityChips(ctx) };
  if (says("specials")) return { topic: "specials", text: a.specials, links: [link(a.seeSpecials, "/flyers")] };
  if (says("about")) return { topic: "about", text: a.about(contact.founded, stores.filter((s) => !s.isHeadOffice).length), links: [link(a.seeStory, "/our-company")] };
  if (says("stock")) return { topic: "stock", text: a.stock, links: [link(a.seeSpecials, "/flyers"), link(a.findStore, "/storefinder")] };

  const found = matchStores(question, stores);
  if (found.length) {
    const reply = storeReply(found, ctx);
    return says("holidays") ? { ...reply, text: `${a.holidays.split(/(?<=[.।])\s/).slice(0, 2).join(" ")} ${reply.text}` } : reply;
  }

  if (says("holidays")) return { topic: "holidays", text: a.holidays, chips: cityChips(ctx) };
  if (says("indican")) return { topic: "indican", text: a.indican, links: [link(a.seeIndican, "/indican")] };
  if (says("events")) return { topic: "events", text: a.events, links: [link(a.seeEvents, "/events")] };
  if (says("near")) return askWhere;
  if (chip === "open" || says("hours")) {
    const retail = stores.filter((s) => !s.isHeadOffice);
    const count = new Map<string, StoreLite[]>();
    for (const s of retail) count.set(`${s.opens}-${s.closes}`, [...(count.get(`${s.opens}-${s.closes}`) ?? []), s]);
    const usual = [...count.values()].sort((x, y) => y.length - x.length)[0][0];
    const open = retail.filter((s) => openState(s, now, lang).open).length;
    return { topic: "hours", text: a.hours(formatHours(usual, lang), open, retail.length), chips: [{ label: c.nearest }, ...cityChips(ctx)] };
  }
  if (says("person")) return person;
  if (says("thanks")) return { topic: "thanks", text: a.thanks, chips: starterChips(t).slice(0, 3) };
  if (says("hello")) return { topic: "hello", text: a.hello, chips: starterChips(t) };
  return { topic: "unknown", text: a.unknown, links: personLinks(ctx), chips: starterChips(t).slice(0, 3) };
}
