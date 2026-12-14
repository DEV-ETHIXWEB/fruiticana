/**
 * localStorage that cannot take a page down.
 *
 * Reading `window.localStorage` itself throws a SecurityError when storage is blocked
 * (Chrome's "Block all cookies", some in-app browsers, enterprise policy, Safari with
 * site data off), and `setItem` throws QuotaExceededError in Safari's private mode. Both
 * happen inside render or inside a click handler, so an unguarded call turns a blocked
 * browser into the site's error screen. A remembered preference is never worth that: when
 * storage is unavailable these helpers behave like an empty store.
 */
export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* preference simply isn't remembered */
  }
}
