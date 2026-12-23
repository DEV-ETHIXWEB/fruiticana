import { NextResponse } from "next/server";
import { isLocale, locales } from "@/i18n/config";
import { getAssistantData } from "@/lib/content";

/**
 * Everything the website assistant knows, in one language, fetched only when a visitor opens
 * it. Built from the same content as the pages and refreshed the same way, so an edit in the
 * Studio (a new flyer, price, event or job) reaches the assistant as soon as it is published.
 */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function GET(_: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return NextResponse.json(await getAssistantData(isLocale(lang) ? lang : "en"));
}
