import type { Special } from "./types";

/**
 * The weekly specials as typed in the Studio, one product per line:
 *
 *   Indian Okra | $2.49 / lb | ਦੇਸੀ ਭਿੰਡੀ
 *
 * name | price | Punjabi name (optional). The flyer itself is a picture, which nothing can
 * look a price up in; this list is what lets the website assistant answer "how much is okra?".
 */
export function parseSpecials(text: string | null | undefined): Special[] {
  return (text ?? "").split("\n").flatMap((line) => {
    const [name, price, pa] = line.split("|").map((x) => x.trim());
    return name && price ? [{ name, price, ...(pa && { pa }) }] : [];
  });
}

/** Lines the Studio should ask the editor to fix. */
export const badSpecialLines = (text: string | undefined) => (text ?? "").split("\n").filter((l) => l.trim() && !/^[^|]+\|[^|]*\d[^|]*(\|[^|]*)?$/.test(l.trim()));
