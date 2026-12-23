import { NextResponse } from "next/server";
import { getStores } from "@/lib/content";

/**
 * The store list for the website assistant, fetched only when a visitor opens it so no page
 * carries it. Built once and refreshed by the same "store" cache tag as the pages.
 */
export const dynamic = "force-static";

export async function GET() {
  const stores = (await getStores()).map(({ slug, name, street, locality, province, postalCode, phone, lat, lng, opens, closes, isHeadOffice }) => ({
    slug, name, street, locality, province, postalCode, phone, lat, lng, opens, closes, isHeadOffice,
  }));
  return NextResponse.json(stores);
}
