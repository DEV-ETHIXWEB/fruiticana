"use client";

import { useEffect, useSyncExternalStore } from "react";

/*
 * Whether the page on screen is the 404 page. The language buttons live in the site chrome,
 * outside the page, and on a 404 "this page in the other language" is another 404: they read
 * this flag and offer the other language's homepage instead.
 */
let notFound = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  notFound = v;
  listeners.forEach((l) => l());
};

export const useIsNotFound = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => notFound,
    () => false,
  );

/** Rendered by not-found.tsx: raises the flag while the 404 page is on screen. */
export function NotFoundFlag() {
  useEffect(() => {
    set(true);
    return () => set(false);
  }, []);
  return null;
}
