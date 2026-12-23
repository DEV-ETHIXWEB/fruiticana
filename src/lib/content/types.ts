import type { PortableTextBlock } from "@portabletext/types";

/** A resolved image, local path (seed) or CDN URL (Sanity) with intrinsic size. */
export type Img = {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** base64 blur placeholder, Sanity only */
  lqip?: string;
};

export type Province = "BC" | "AB";

export type FlyerRegion = "greater-vancouver" | "chestermere" | "edmonton" | "calgary";

export type Store = {
  slug: string;
  name: string;
  /** Neighbourhood / city grouping used for filtering (matches the legacy locator) */
  city: string;
  street: string;
  locality: string;
  province: Province;
  postalCode?: string;
  phone: string;
  lat: number;
  lng: number;
  /** 24h "HH:MM", every store keeps the same hours seven days a week */
  opens: string;
  closes: string;
  flyerRegion: FlyerRegion;
  isHeadOffice?: boolean;
};

/** One line of the weekly specials: price exactly as shoppers read it ("$2.49 / lb", "2 bunches for $1.48"). */
export type Special = { name: string; price: string; pa?: string };

export type Flyer = {
  region: FlyerRegion;
  label: string;
  image: Img;
  validFrom?: string;
  validTo?: string;
  /** the products and prices on the flyer, for the website assistant */
  specials?: Special[];
  /** Punjabi text from the CMS (blank fields fall back, see content/localize.ts) */
  pa?: { label?: string; imageAlt?: string };
};

export type CampaignBanner = {
  id: string;
  image: Img;
  href?: string;
  label: string;
  /** Last day the banner shows (YYYY-MM-DD, Pacific time); after it the banner hides itself */
  endsOn?: string;
  pa?: { label?: string; imageAlt?: string };
};

/**
 * A festival or seasonal feature (Diwali giveaway, Vaisakhi, mango season...), built in code
 * from text rather than a flat banner image. Shown on the homepage from startsOn to endsOn.
 */
export type Promo = {
  id: string;
  /** small line above the title, e.g. "Diwali 2026" */
  kicker: string;
  /** wrap a word in *asterisks* for the accent style */
  title: string;
  /** how the dates read, e.g. "October 25 to November 8" */
  dates: string;
  body: string;
  /** up to three "how it works" steps */
  steps: string[];
  sponsors: string[];
  ctaLabel: string;
  ctaHref: string;
  finePrint?: string;
  startsOn?: string;
  endsOn?: string;
  theme: "diwali" | "harvest";
  pa?: { kicker?: string; title?: string; dates?: string; body?: string; steps?: string[]; ctaLabel?: string; finePrint?: string };
};

export type Video = {
  youtubeId: string;
  title: string;
  caption?: string;
  poster: Img;
  pa?: { title?: string; caption?: string; posterAlt?: string };
};

export type Post = {
  slug: string;
  title: string;
  date: string;
  category: string;
  excerpt: string;
  image?: Img;
  body: PortableTextBlock[];
  seoTitle?: string;
  seoDescription?: string;
  pa?: { title?: string; category?: string; excerpt?: string; imageAlt?: string; body?: PortableTextBlock[]; seoTitle?: string; seoDescription?: string };
};

export type Event = {
  id: string;
  title: string;
  start: string;
  end?: string;
  location?: string;
  description?: string;
  pa?: { title?: string; location?: string; description?: string };
};

export type Page = {
  slug: string;
  title: string;
  eyebrow?: string;
  intro?: string;
  heroImage?: Img;
  body: PortableTextBlock[];
  seoTitle?: string;
  seoDescription?: string;
  pa?: { title?: string; eyebrow?: string; intro?: string; heroAlt?: string; body?: PortableTextBlock[]; seoTitle?: string; seoDescription?: string };
};

export type SiteSettings = {
  name: string;
  tagline: string;
  founded: number;
  phone: string;
  email: string;
  jobsEmail: string;
  headOffice: { street: string; locality: string; province: Province; postalCode: string };
  mission: string;
  companySummary: string;
  presidentQuote: string;
  presidentName: string;
  presidentTitle: string;
  socials: { label: string; href: string }[];
  warehouseSqFt: number;
  announcement?: { text: string; href?: string };
  /** WhatsApp channel for weekly deals; shown in the footer and on the flyers page once set */
  whatsappUrl?: string;
  /** Delivery services Fruiticana sells through (Instacart, Uber Eats...); shown on the flyers page once set */
  deliveryLinks?: { label: string; href: string }[];
  pa?: { tagline?: string; mission?: string; companySummary?: string; presidentQuote?: string; presidentName?: string; announcementText?: string };
};

export type EmploymentType = "full-time" | "part-time" | "seasonal";

/** An open position, managed in the CMS (Studio, "Job opening"). */
export type Job = {
  id: string;
  title: string;
  store?: string;
  type: EmploymentType;
  description: string;
  posted: string;
  pa?: { title?: string; description?: string };
};

/** What the website assistant is given (see getAssistantData). */
export type AssistantStore = Pick<Store, "slug" | "name" | "street" | "locality" | "province" | "postalCode" | "phone" | "lat" | "lng" | "opens" | "closes" | "flyerRegion" | "isHeadOffice">;
export type AssistantData = {
  stores: AssistantStore[];
  contact: Pick<SiteSettings, "phone" | "email" | "jobsEmail" | "founded" | "presidentName" | "presidentTitle" | "whatsappUrl" | "socials"> & { delivery: { label: string; href: string }[]; announcement?: string };
  flyers: (Pick<Flyer, "region" | "label" | "validFrom" | "validTo"> & { specials: Special[] })[];
  events: Pick<Event, "id" | "title" | "start" | "end" | "location" | "description">[];
  promos: Pick<Promo, "id" | "kicker" | "dates" | "body" | "startsOn" | "endsOn" | "ctaLabel" | "ctaHref">[];
  jobs: Pick<Job, "id" | "title" | "store" | "type" | "description">[];
  /** the banners running on the homepage, newest campaign first */
  highlights: { label: string; href: string; endsOn?: string }[];
  /** the site's own copy in short passages, searched for anything the topics above don't cover */
  passages: { title: string; href: string; text: string }[];
};
