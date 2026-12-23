import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { fontVariables } from "../fonts";
import { htmlLang, isLocale, locales, punjabiLive } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { I18nProvider } from "@/i18n/I18nProvider";
import { LanguageLoader } from "@/i18n/LanguageLoader";
import { langSwitchBoot } from "@/i18n/transition";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { a11yBoot } from "@/lib/a11y";
import { SITE_URL } from "@/lib/site";
import { SiteShell } from "./SiteShell";
import { TrackClicks } from "@/components/analytics/TrackClicks";
import "../globals.css";

/** Both languages are pre-rendered; any other first segment is a 404. */
export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = getDictionary(isLocale(lang) ? lang : "en");
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.home.metaTitle, template: "%s | Fruiticana" },
    description: t.site.defaultDescription,
    applicationName: "Fruiticana",
    keywords: [...t.site.keywords],
    authors: [{ name: "Fruiticana" }],
    formatDetection: { telephone: true, address: true },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    // Search Console / Bing Webmaster ownership tokens, set in the hosting environment
    verification: {
      ...(process.env.GOOGLE_SITE_VERIFICATION && { google: process.env.GOOGLE_SITE_VERIFICATION }),
      ...(process.env.BING_SITE_VERIFICATION && { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } }),
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#fcee05",
  colorScheme: "light",
};

/*
 * Vercel Web Analytics: cookieless, aggregate visit counts (described in the privacy policy).
 * Switch it on in the Vercel project's Analytics tab, then set ENABLE_VERCEL_ANALYTICS=1 and
 * redeploy: until Analytics is enabled the script 404s, which shows as a console error. The
 * queue lets track() calls made before the script loads still count.
 */
const analyticsOn = process.env.VERCEL === "1" && process.env.ENABLE_VERCEL_ANALYTICS === "1";
const analyticsQueue = "window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};";

/* Prerender the other language as soon as the reader shows intent (hover / press on a
   language link), so the switch is instant. Chromium only; elsewhere it is a normal link. */
const speculation = JSON.stringify({ prerender: [{ where: { selector_matches: "a[hreflang]" }, eagerness: "moderate" }] });

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    // the language ring marks <html> before React arrives (transition.ts), which is a
    // difference from the server HTML by design
    <html lang={htmlLang[lang]} className={fontVariables} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        {/* The reader's accessibility settings, back in place before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: a11yBoot }} />
        {/* First in the body, so the language ring is part of the first frame: on the way
            into the other language it has to be up before anything else is painted (a
            streamed page can paint before the end of the body arrives). */}
        {punjabiLive && (
          <>
            <script dangerouslySetInnerHTML={{ __html: langSwitchBoot }} />
            <LanguageLoader />
          </>
        )}
        <I18nProvider lang={lang}>
          <MotionProvider>
            <SiteShell>{children}</SiteShell>
          </MotionProvider>
        </I18nProvider>
        {/* last in the body: an inline script waits for the stylesheet, and here that holds
            up nothing (at the top it would delay discovering the hero image) */}
        <TrackClicks />
        {analyticsOn && (
          <>
            <script dangerouslySetInnerHTML={{ __html: analyticsQueue }} />
            <script defer src="/_vercel/insights/script.js" />
          </>
        )}
        {punjabiLive && <script type="speculationrules" dangerouslySetInnerHTML={{ __html: speculation }} />}
      </body>
    </html>
  );
}
