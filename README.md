# Fruiticana website

The rebuild of [fruiticana.com](https://www.fruiticana.com): 25 South Asian grocery stores across BC and Alberta, since 1994.

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Motion · MapLibre · Sanity (headless CMS)

## Quick start

```bash
npm install          # also copies the MapLibre worker into public/vendor
npm run dev          # http://localhost:3000  (use -- -p 4317 if 3000 is taken)
```

The site runs with **no configuration**: every page, store, flyer and image from the legacy site is bundled as seed content in `src/lib/content/seed`. Connect Sanity when you're ready to edit content in a CMS.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` · `npm run typecheck` | ESLint · TypeScript |
| `npm run seed` | Imports all seed content and images into Sanity (idempotent) |
| `npm run qa -- /path out 1440` | Full-page screenshot + console/network errors for one route |
| `node scripts/qa-sweep.mjs / /flyers …` | Every route at 1440 + 390px: errors, overflow, h1, meta length, stray dashes |
| `node scripts/qa-footer.mjs [dir]` | Footer screenshots at 4 breakpoints + WCAG contrast + link check (writes to `qa-output/`) |
| `node scripts/qa-sections.mjs <route> [dir]` | Per-section audit at 5 viewports: section fits one screen, no text overlap, no clipping/ellipsis/clipped placeholders, no image over text, no oversized images, no overflow. Writes section screenshots |
| `node scripts/qa-pages.mjs <dir> <width> <routes…>` | Full-page captures + grid-edge alignment audit |
| `node scripts/qa-lcp.mjs <routes…>` | Real first-load LCP element per route (desktop + mobile) |
| `node scripts/qa-vitals.mjs` | Core Web Vitals (LCP, CLS, TBT) and bytes downloaded per page, desktop and a 4x-throttled phone, against the "good" thresholds |
| `node scripts/qa-flows.mjs` | The shopper journeys end to end: contact form validation, store locator filters and postal codes, language switch both ways, flyer reader |
| `node scripts/qa-a11y.mjs` | Reduced motion is honoured, the mobile menu keeps focus off the page behind it, the flyer reader traps focus and releases the scroll |
| `node scripts/qa-widgets.mjs` | Accessibility panel (every setting, reload, reset, largest text at 5 widths without sideways scroll), website assistant, native scroll speed |
| `npx tsx scripts/qa-assistant.mts` | The assistant's answers: 75 real questions in English, romanised Punjabi and Gurmukhi against the topic or store expected |
| `node scripts/qa-security.mjs` | Attacks a local production build: headers, redirects, exposed files, secrets in the bundle, API abuse, script injection, forged posts, header injection, disguised uploads, flooding. Start the server as shown at the top of the script (nothing real is sent) |
| `node scripts/qa-storage.mjs` | Every page still works where `localStorage` / `sessionStorage` throw (cookies blocked, in-app browsers, Safari private) |

QA scripts use Playwright (`npx playwright install chromium` once).

## Content (headless)

`src/lib/content/index.ts` is the only data API the pages use. Each getter queries Sanity and **falls back to the seed** if Sanity isn't configured, returns nothing, or errors, so the site is never blank.

To enable the CMS:

1. Create a project at sanity.io/manage and copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SANITY_PROJECT_ID`, and `SANITY_API_WRITE_TOKEN` (Editor token).
3. `npm run seed` to import everything.
4. Edit at **/studio**: site settings, weekly flyers, homepage banners, stores, pages, community posts, events, commercials. Contact and newsletter submissions land in **Inbox** when the write token is set.
5. Add a Sanity webhook to `POST /api/revalidate` (projection `{_type, "slug": slug.current}`, secret `SANITY_REVALIDATE_SECRET`) so edits go live instantly.

Weekly flyer swap: Studio → Weekly flyers → replace the image for the region. Newest flyer per region wins.

Festival feature (Diwali giveaway, Vaisakhi, mango season): Studio → Festival features. A designed homepage section built from text (title, dates, three "how it works" steps, sponsors, button, fine print) in English and Punjabi, shown from "First day shown" to "Last day shown" (Pacific time) with a live "days left" badge. Nothing to design: fill in the words and it appears under the hero. Until any feature exists in the Studio, the bundled Diwali 2026 giveaway is used.

## Forms

Privacy rules to keep: the Sanity dataset is public (the site reads it without a token), so submissions are saved under a dotted id (`submission.<uuid>`), which Sanity returns only to signed-in editors. Résumés are never stored in Sanity, only attached to the e-mail, so job applications need `RESEND_API_KEY`. More than six sends in ten minutes from one address are refused with an honest message.

`src/app/actions.ts`: Zod validation, honeypot, minimum fill time, per-IP throttle. Delivery goes to Resend (`RESEND_API_KEY` + `CONTACT_TO_EMAIL`) and/or the Sanity inbox. In production with neither configured the form shows an honest error (with the phone/email) instead of silently dropping messages.

## SEO

- Legacy URLs kept (`/storefinder`, `/flyers`, `/blog`, `/our-company`, `/indican`, …); changed or dead legacy paths 301 in `next.config.ts`.
- Every store has its own page `/storefinder/[slug]` with `GroceryStore` JSON-LD (geo, hours, phone) for local search.
- Organization, WebSite, BreadcrumbList, ItemList, NewsArticle and Event structured data.
- `sitemap.xml`, `robots.txt`, generated Open Graph image, manifest, canonical URLs, titles ≤ 65 and descriptions ≤ 160 chars.

## Notes

- Store hours and open/closed status are computed in each store's own time zone (BC vs Alberta).
- Map tiles: OpenFreeMap (free, no key). Postal-code search geocodes via `/api/geocode` (validated Canadian postal codes only, cached 24h).
- Commercials play on a muted loop when in view; one YouTube video blocks embedding and links out. The Global News clip uses Global's official player, which can't loop; set `newsClip.loopSrc` to a licensed MP4 to loop it.
- Images are served as AVIF/WebP at quality 90 up to 3840px. Many legacy photos are under 1000px wide; upload original high-res files in the Studio for sharper results.
- Layout rule: on screens 1024px and up every homepage section fits one viewport (sizes use `svh` as well as `vw`); on phones, collections become swipe rows. `qa-sections.mjs` enforces it.
- Above-the-fold entrances are CSS animations (`.enter-*`, `.split-word` in `globals.css`), so the hero never waits for JavaScript and LCP stays fast. Scroll reveals use Motion.
- Fonts are self-hosted via `next/font` with only the axes in use (Fraunces SOFT, Instrument Sans default). Minimum text size is 12px; colour tokens are tuned for WCAG AA.
- `experimental.turbopackFileSystemCacheForBuild` is off: the persistent build cache shipped stale CSS after `@theme` token edits.
- Homepage hero video lives in `public/video/`: a 10s seamless loop of two clips (crossfaded, with the tail dissolving back into the head, mirrored so the subject sits right of the headline). Frames were AI-upscaled locally (Real-ESRGAN x4plus) to 1080p and motion-interpolated from 24 to 48fps. Desktop 1920x1080 and phone 608x1080 crops, each in 10-bit AV1 (served first), 10-bit HEVC (Safari) and H.264 (fallback, desktop at 720p), plus first-frame posters that are the LCP image. `HeroVideo` never plays for reduced-motion or Save-Data users, pauses off-screen, and has a pause control (WCAG 2.2.2). To replace it, keep the same file names and sizes.
- Buttons share one tactile 3D style (`.btn-3d` + a colour class such as `.btn-chili`, or `.btn-glass` / `.btn-glass-dark` for outline buttons) defined in `globals.css`; `Button` / `ButtonLink` apply it per variant.
- The logo is fully vector and traced from the client's original artwork (`scripts/brand/source/logo-original.png`) by `python3 scripts/brand/trace-logo.py`: the wordmark and brush strokes (`public/brand/wordmark*.svg`) and the apple mark with its gloss and white rim (`public/brand/apple.svg`, plus the square `scripts/brand/mark.svg` used for favicons and map pins). `<Logo tone="color" | "light" />` assembles them on the original 482 x 118 grid with "SINCE 1994" as live text. `node scripts/brand/build-logo.mjs` renders `public/brand/logo*.svg` / `logo*.png` (1446px) for Open Graph and structured data, and `node scripts/brand/build-icons.mjs` the favicons. If the client supplies an official vector logo, drop it in and these scripts become optional.
- Favicons and app icons are generated from the vector mark `scripts/brand/mark.svg`: `node scripts/brand/build-icons.mjs` writes `src/app/icon.svg`, `favicon.ico`, `icon.png`, `apple-icon.png` and the PWA icons.
- `node scripts/qa-glyphs.mjs` checks every sitemap page at four viewports for text cut by a clipping parent (descenders, italic overhangs) or truncated with an ellipsis / line-clamp.
- Languages: English and Punjabi (Gurmukhi). English keeps every existing URL; Punjabi mirrors each page under `/pa`. `src/proxy.ts` rewrites English requests to the `en` tree, so URLs never change. Interface text lives in `src/i18n/dictionaries/en.ts` and `pa.ts`, and `pa.ts` is typed against `en.ts`, so a missing Punjabi string fails the build. Use `Link` from `@/i18n/Link` (it keeps visitors in their language). The Punjabi version is live by default: a language button in the header and mobile menu, plus, from 1024px, a sticky language tab on the right edge of every page (`src/i18n/LanguageRail.tsx`, sized to the page gutter; phones and tablets use the header button, which is always on screen; `node scripts/qa-rail.mjs` checks it never covers a link or button). Setting `NEXT_PUBLIC_PUNJABI_LIVE=0` is an emergency off switch: buttons hidden, `/pa` returns 404.
- Switching language is a cross-document view transition (`@view-transition` in `globals.css`): the page dissolves into the other language while the header and toggle stay put and the toggle's highlight glides across. The other language is prerendered on hover (speculation rules in `[lang]/layout.tsx`), and the new page opens at the same section the reader was on (`useLanguageLink` + the restore script at the end of the layout body; kept last so it never delays the hero image). Reduced-motion users get an instant swap.
- Punjabi release checklist: (1) a native speaker signs off `docs/punjabi-review.csv` (regenerate with `npm run i18n:review`; every English line beside its Punjabi line); (2) apply any corrections in `pa.ts` / `seed/pa.ts` following `src/i18n/GLOSSARY.md`; (3) `npm run build && npm run og:pa` to redraw the Punjabi share images; (4) `node scripts/qa-i18n.mjs` (leftover English on /pa pages) and `QA_LANG=pa node scripts/qa-glyphs.mjs`; (5) commit and deploy. The sitemap lists both languages with hreflang alternates.
- Punjabi content in the CMS: every page, post, banner, flyer, commercial, event and the site settings have a "Punjabi (ਪੰਜਾਬੀ)" tab (`npm run seed` fills it from the bundled translation). Each Punjabi field shows, in order: the CMS Punjabi text, the bundled translation while the English is unchanged, then the English. So if an editor changes the English and not the Punjabi, Punjabi visitors see the new English rather than an outdated translation (`src/lib/content/localize.ts`).
- Punjabi share images: next/og cannot shape Gurmukhi, so `scripts/build-og-pa.mts` draws the Punjabi Open Graph cards (home and every store) in Chromium with the site's fonts into `public/og/pa/`. A store added later falls back to its English card until the script is re-run.
- Feature icons are a custom 3D set (`<Icon3D name="..." />`, `public/icons3d/*.webp`), modelled in three.js in the brand palette. Edit the models in `scripts/icons/studio.html`, then run `node scripts/icons/build.mjs` (renders, trims and writes 256px WebP). Small UI glyphs (arrows, close, search) and social logos stay as line icons in `Icon.tsx`.
- Privacy policy: `/privacy` (English and Punjabi, text in the dictionaries under `privacy`). It describes exactly what the site collects and which services handle it; have Fruiticana's counsel review it, and update its `UPDATED` date and text whenever a form, service or tracking change is made. Contact and application forms link to it.
- Analytics: Vercel Web Analytics (cookieless, no consent banner needed). The script loads only on Vercel builds with `ENABLE_VERCEL_ANALYTICS=1`: switch Analytics on in the Vercel project's Analytics tab first, then set that variable and redeploy (without the tab enabled the script 404s). Events: Call, Directions, Language switch, Quick tab, Flyer region / zoom / save, Delivery service, WhatsApp channel, Newsletter sign-up, Alert sign-up, Contact sent (with topic), Job application. Add more with `data-track="Name"` on any link or button, or `track()` from `src/lib/track.ts`. Never put personal information in event data.
- Careers: open positions are "Job opening" documents in the Studio (English and Punjabi tabs, a "Show on the website" switch). Each appears on /employment with an Apply link and as a Google for Jobs listing (JobPosting data). The application form attaches the résumé (PDF or Word, max 3 MB) to an email to `JOBS_TO_EMAIL` and stores it in the Studio inbox when the Sanity token is set.
- Party and bulk orders are a contact-form topic with event date and guest count.
- Rajan mango alert: sign-up on /mangoes, added to the Mailchimp audience (tagged when `MAILCHIMP_MANGO_TAG_ID` is set) and recorded as "Rajan mango alert".
- WhatsApp channel and delivery services (Instacart, Uber Eats, DoorDash...): fields in Site settings. They appear in the footer and on /flyers only once filled in.
- Forms keep what the visitor typed when the server sends back an error (`useKeepValues.ts`); React would otherwise reset them.
- Local SEO pages: `/indian-grocery-store/<city>` (e.g. `/indian-grocery-store/surrey`), one per municipality with a store, in English and Punjabi (`src/lib/cities.ts`, page in `src/app/[lang]/indian-grocery-store/[city]`). Built from the store list, so a store added in the Studio appears on its city page automatically and a new city gets a page. Each lists the city's stores with live open/closed status, hours, phone and directions, the region's flyer, and answers to common questions computed from the real data (FAQPage, ItemList and BreadcrumbList structured data). Linked from the footer city chips, the store finder's city headings, every store page's breadcrumb and the site map.
- SEO checks: `node scripts/qa-seo.mjs` audits every sitemap URL (status, title and description length, canonical, hreflang, one h1, share image, alt text, JSON-LD, duplicates). Sitemap dates come from `CONTENT_UPDATED` in `src/app/sitemap.ts` (bump it when page copy changes); the homepage and flyers use the build date because they change weekly. Mixed-case URLs 308 to lower case (`src/proxy.ts`).
- Search Console / Bing: set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` in Vercel, then submit `https://www.fruiticana.com/sitemap.xml` in both tools.
- Error pages: branded 404 (`not-found.tsx`), page errors (`[lang]/error.tsx`, in the visitor's language, with Try again) and a bilingual last-resort `global-error.tsx`.
- Hero film downloads only after the page has loaded and gone idle (`HeroVideo.tsx`), so on slow phones it never competes with the poster image (the LCP).
- Brand colours (client feedback, Dec 2026): every green is the logo's own green (`--color-leaf: #007034`, with `forest` / `forest-deep` as deeper shades of the same hue), and the header and footer use the weekly flyer's yellow (`--color-flyer: #fcee05`). Both are tokens in `globals.css`. Indican's own palette is still to come from the client (Rajan); it will apply to `/indican` only.
- Weekly flyer (`/flyers`, `FlyerViewer.tsx`): the flyer fills the full content width and reads top to bottom like the printed page, with the region tabs and Full screen / Save in a sticky bar. Full screen opens a reader that starts at "fit to width" (scroll down the page), with "Whole page", zoom buttons, + / - / 0, Ctrl or Cmd + scroll and trackpad pinch, two-finger pinch and double tap on phones, mouse drag to move, Esc to close. It shows the original image file, unresized, so the small print stays sharp.
- "Powered by Ethixweb" is off until the client agrees. `agencyCredit` in `src/lib/site.ts` switches it on in the footer, both help panels and the assistant's answers (then check with `QA_CREDIT=1 node scripts/qa-widgets.mjs`).
- Help buttons on every page (`src/components/widgets/WidgetDock.tsx`): accessibility options bottom left, website assistant bottom right (full screen on phones: `.chat-panel` in `globals.css` and `WidgetDock.tsx`; closing it keeps the conversation). Each panel's code downloads only when first opened.
  - Accessibility panel: text size, high contrast, highlighted links, readable font, text spacing, stop motion, big cursor, reading guide, read aloud (offered only where the device has a voice for the page's language). Settings are `data-a11y-*` attributes on `<html>` styled at the end of `globals.css`, saved on the visitor's device (`src/lib/a11y.ts`). In components use `useReducedMotion` from `components/motion/useStill.ts`, never Motion's own, so "Stop motion" is respected.
  - Assistant: no AI service, account or per-message cost. Everything runs in the browser from `src/components/widgets/assistant/`: `language.ts` (slang, typos, romanised Punjabi, Gurmukhi), `prices.ts` (product names and synonyms) and `engine.ts` (topics, follow-up questions, search across page copy). It answers only from `/api/assistant/en|pa`, which is built from the same content as the pages and refreshes when something is published in the Studio; anything else gets an honest "I don't want to guess" and a way to reach a person. Add phrases in `WORDS`, answers in the dictionaries, then run `npx tsx --conditions=react-server scripts/qa-assistant.mts` (`-v` prints the answers). Only the topic of an answer is counted in analytics, never what was typed.
  - Weekly prices: a flyer is a picture, so the assistant can only quote prices typed in the Studio, Weekly flyer, "Products and prices" (one per line: `Indian Okra | $2.49 / lb | ਦੇਸੀ ਭਿੰਡੀ`). After the flyer's last day it says the prices may have changed.
  - Checking in: 25 seconds after a conversation is closed it asks once "are you still there?" with a bell, a short shake and, on Android, a vibration (iPhones don't allow websites to vibrate). At most twice a visit, never after it is dismissed (`WidgetDock.tsx`).
- Store share images: `/share/<lang>/<store>.png` (`src/app/share`), drawn at build time.
- Scrolling is the browser's own, with no smooth-scroll library: one delayed every wheel notch by up to 0.7s.
- Homepage quick tabs (`QuickRail.tsx`): "Weekly Specials" and "Store Locations" slide in once the visitor scrolls past the hero and slide away over the footer. Phones and tablets: two 52px-high buttons along the bottom (`qa-widgets.mjs` checks size and spacing). From 1024px: tabs on the left edge, sized to the page gutter like the language tab (`qa-rail.mjs` checks both). Clicks are tracked as "Quick tab".
- Store locator: "Our stores, city by city" shows how many stores each city has (grouped by province, busiest first). It is built from the store list, so a new city (Langley, say) appears as soon as its first store is added in the Studio.
- House style: no em or en dashes in copy, code or comments.

## Structure

```
src/app/[lang]/        pages, one tree per language (en at the old URLs, pa under /pa)
src/i18n/              languages: config, dictionaries (en/pa), provider, Link, switcher, GLOSSARY.md
docs/                  punjabi-review.csv (bilingual sign-off sheet, generated)
src/proxy.ts           language routing (rewrites English, serves /pa, 308s /en)
src/app/api/           geocode, revalidate
src/app/studio/        embedded Sanity Studio
src/components/        layout, home, page, stores, flyers, forms, motion, ui
src/lib/content/       types, seed data, Sanity-backed getters
src/sanity/            client, env, schemas
scripts/               seed + QA tooling
```
