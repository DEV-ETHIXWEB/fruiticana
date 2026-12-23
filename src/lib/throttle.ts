/*
 * Best-effort limit on how often one address may do something, in this server instance's
 * memory. It stops casual flooding of the forms and the postal code lookup without an extra
 * service; a determined attack from many addresses is the host firewall's job.
 */
const WINDOW_MS = 10 * 60_000;
/** Addresses kept at once, so a long-lived instance never grows without bound. */
const MAX_TRACKED = 5000;
const recent = new Map<string, number[]>();

/** Drop addresses whose last attempt is older than the window, so the map stays bounded. */
function sweep(now: number) {
  for (const [key, hits] of recent) if (now - hits[hits.length - 1] >= WINDOW_MS) recent.delete(key);
  // Still oversized (an attack from many addresses): drop the oldest entries, which are
  // first in insertion order. Throttling is best-effort; memory is not.
  if (recent.size > MAX_TRACKED) for (const key of [...recent.keys()].slice(0, recent.size - MAX_TRACKED)) recent.delete(key);
}

/** The visitor's address. The host sets this header itself, replacing anything a client sends. */
export const clientIp = (headers: Headers) => headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) || "local";

/** Counts this attempt; true once there are more than `max` in ten minutes. */
export function tooMany(bucket: string, ip: string, max: number) {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  sweep(now);
  const hits = (recent.get(key) ?? []).filter((t) => now - t < WINDOW_MS).slice(-max);
  hits.push(now);
  // re-inserted, so insertion order stays "least recently seen first"
  recent.delete(key);
  recent.set(key, hits);
  return hits.length > max;
}
