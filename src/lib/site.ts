export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.fruiticana.com").replace(/\/$/, "");

/**
 * tel: link for a North American number however it was typed ("604-502-0005",
 * "(604) 502 0005", "+1 604 502 0005"): the country code is added once, never twice.
 */
export const telHref = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return `tel:+1${digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits}`;
};

/**
 * "Powered by Ethixweb" in the footer, the assistant and the accessibility panel, and the
 * assistant's answer naming who built the site. Off until Fruiticana has agreed to it.
 */
export const agencyCredit: boolean = false;

export const absoluteUrl = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** Site navigation. Labels and blurbs live in the dictionaries (`nav` / `navBlurb`), keyed by id. */
export const nav = [
  {
    id: "ourCompany",
    href: "/our-company",
    children: [
      { id: "ourStory", href: "/our-company" },
      { id: "commitment", href: "/commitment-to-quality" },
      { id: "farmToTable", href: "/farm-to-table" },
      { id: "employment", href: "/employment" },
    ],
  },
  { id: "indican", href: "/indican" },
  {
    id: "community",
    href: "/blog",
    children: [
      { id: "stories", href: "/blog" },
      { id: "events", href: "/events" },
      { id: "mangoes", href: "/mangoes" },
      { id: "report", href: "/forced-and-child-labour-report-2024-25" },
    ],
  },
  { id: "weeklySpecials", href: "/flyers" },
  { id: "storeLocator", href: "/storefinder" },
  { id: "contact", href: "/contact" },
] as const;

type NavDict = { nav: Record<string, string>; navBlurb: Record<string, string> };
/** The navigation with labels (and child blurbs) in the given dictionary's language. */
export const localizedNav = (t: NavDict) =>
  nav.map((item) => ({
    ...item,
    label: t.nav[item.id],
    children: "children" in item ? item.children.map((c) => ({ ...c, label: t.nav[c.id], blurb: t.navBlurb[c.id] })) : undefined,
  }));

export const regionLabels = {
  "greater-vancouver": "Greater Vancouver",
  calgary: "Calgary",
  chestermere: "Chestermere",
  edmonton: "Edmonton",
} as const;

/** Anchor id for a city group in the store directory, e.g. "city-new-westminster". */
export const citySlug = (city: string) => `city-${city.toLowerCase().replace(/[^a-z]+/g, "-")}`;
