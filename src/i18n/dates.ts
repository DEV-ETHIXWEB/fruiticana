import type { Locale } from "./config";
import { formatTime } from "@/lib/hours";

/*
 * Dates formatted in the browser. Chrome ships without Punjabi month and day names (it writes
 * "M10 29"), so they are spelled out here. Server Components can keep using Intl, which has them.
 */
const MONTHS = ["ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ"];
const DAYS: Record<string, string> = { Sun: "ਐਤਵਾਰ", Mon: "ਸੋਮਵਾਰ", Tue: "ਮੰਗਲਵਾਰ", Wed: "ਬੁੱਧਵਾਰ", Thu: "ਵੀਰਵਾਰ", Fri: "ਸ਼ੁੱਕਰਵਾਰ", Sat: "ਸ਼ਨਿੱਚਰਵਾਰ" };

/** "October 29" / "29 ਅਕਤੂਬਰ". A plain YYYY-MM-DD is that day everywhere; a full time is read in Vancouver. */
export function dayMonth(iso: string, lang: Locale, month: "long" | "short" = "long") {
  const timeZone = iso.length > 10 ? "America/Vancouver" : "UTC";
  const date = new Date(iso);
  if (lang !== "pa") return new Intl.DateTimeFormat("en-CA", { month, day: "numeric", timeZone }).format(date);
  const [m, d] = new Intl.DateTimeFormat("en-US", { month: "numeric", day: "numeric", timeZone }).format(date).split("/").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** Day, date and time in Vancouver: "Wednesday, December 23, 1:05 PM". */
export function vancouverNow(now: Date, lang: Locale) {
  const timeZone = "America/Vancouver";
  if (lang !== "pa") return new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(now).replace(/\.$/, "");
  const day = DAYS[new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone }).format(now)];
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(now);
  return `${day}, ${dayMonth(now.toISOString(), "pa")}, ${formatTime(time, "pa")}`;
}
