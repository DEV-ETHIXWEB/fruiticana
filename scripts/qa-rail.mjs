// (From 1024px, where they are tabs on the edges. Below that the quick links are a bottom bar like the
// help buttons, and page content scrolls under it: qa-widgets.mjs checks their size and spacing.)
// Checks that the sticky language tab (right edge) and the homepage's Weekly Specials / Store
// Locations tabs (left edge, shown once scrolled past the hero) never sit on top of a link, button,
// form field or any visible text: on every sitemap page (both languages), at four viewports, scrolled top to bottom.
// Usage: node scripts/qa-rail.mjs   Env: QA_BASE (default http://localhost:4318)
import { chromium } from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const xml = await (await fetch(`${base}/sitemap.xml`)).text();
const routes = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const viewports = [[1440, 900], [1280, 800], [1024, 768], [1399, 900]];
const browser = await chromium.launch();
let total = 0;
// viewports side by side, each split in two, so the whole site takes minutes rather than an hour
await Promise.all(viewports.flatMap((v) => [0, 1].map(async (half) => {
  const [width, height] = v;
  const page = await browser.newPage({ viewport: { width, height } });
  for (const route of routes.filter((_, i) => i % 2 === half)) {
    await page.goto(base + route, { waitUntil: "networkidle" });
    const hits = await page.evaluate(async () => {
      const langRail = [...document.querySelectorAll("nav[data-qa-i18n-skip]")].find((n) => getComputedStyle(n).position === "fixed");
      if (!langRail) return ["NO RAIL"];
      const quickRail = document.querySelector("nav[data-qa-rail='quick']");
      const rails = [langRail, quickRail].filter(Boolean);
      const inRail = (el) => rails.some((r) => r.contains(el));
      const found = new Set();
      // the part of an element you can actually see: its box cut by every clipping ancestor
      const visibleBox = (el, b) => {
        let { left, top, right, bottom } = b;
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if (cs.overflowX === "visible" && cs.overflowY === "visible" && cs.clipPath === "none") continue;
          const c = e.getBoundingClientRect();
          left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
        }
        return { left, top, right, bottom };
      };
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.5) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((r) => setTimeout(r, quickRail ? 650 : 90)); // the quick tabs slide in over 0.5s
        for (const rail of rails) {
        if (rail.inert) continue; // hidden (quick tabs before the hero is passed / over the footer)
        const r = [...rail.querySelectorAll("a,span")].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height).reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }));
        for (const el of document.querySelectorAll("a[href],button,input,select,textarea,[role=button],iframe")) {
          if (inRail(el)) continue;
          const raw = el.getBoundingClientRect();
          const b = visibleBox(el, raw);
          const cs = getComputedStyle(el);
          if (!raw.width || !raw.height || cs.visibility === "hidden" || cs.display === "none") continue;
          // ignore anything clipped away by a scroll row (swipe carousels show the next card under the edge on purpose)
          const clip = el.closest("[class*='overflow-x'],[class*='snap-x']");
          if (clip) continue;
          const ox = Math.min(b.right, r.right) - Math.max(b.left, r.left);
          const oy = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
          // the tab is sized to the page gutter, so nothing should sit under it
          if (ox > 2 && oy > 2) found.add(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || "").trim().slice(0, 40)}" overlap ${Math.round(ox)}px`);
        }
        // and never over visible text
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || !n.textContent.trim() || inRail(el) || el.closest("[class*='overflow-x'],[class*='snap-x'],[aria-hidden='true'],.sr-only")) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const rb of range.getClientRects()) {
            const b = visibleBox(el, rb);
            const ox = Math.min(b.right, r.right) - Math.max(b.left, r.left);
            const oy = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
            if (ox > 2 && oy > 2) found.add(`text "${n.textContent.trim().slice(0, 40)}" overlap ${Math.round(ox)}px`);
          }
        }
        }
      }
      return [...found];
    });
    if (hits.length) console.log(`${width} ${route}\n  ${hits.join("\n  ")}`);
    total += hits.length;
  }
  await page.close();
})));
await browser.close();
console.log(`\n${routes.length} pages x ${viewports.length} viewports: ${total} overlaps`);
