// Core Web Vitals and what each page actually downloads, measured on the production build.
// The phone pass throttles the CPU 4x, which is roughly a mid-range Android.
// Usage: node scripts/qa-vitals.mjs   Env: QA_BASE (default http://localhost:4318)
import { chromium } from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
// "Good" thresholds, the ones Search Console reports against.
const BUDGET = { lcp: 2500, cls: 0.1, blocking: 200 };
const routes = ["/", "/flyers", "/storefinder", "/contact", "/pa"];
const browser = await chromium.launch();
const rows = [];
const problems = [];

for (const route of routes) {
  for (const [label, width, height, cpu] of [["desktop", 1440, 900, 1], ["phone", 390, 844, 4]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    if (cpu > 1) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await page.goto(base + route, { waitUntil: "load" });
    await page.waitForTimeout(3500);
    const m = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const out = { lcp: 0, cls: 0, fcp: 0, blocking: 0 };
          out.fcp = Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0);
          const watch = (type, fn) => {
            try {
              new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true });
            } catch {}
          };
          watch("largest-contentful-paint", (e) => (out.lcp = Math.round(e.startTime)));
          watch("layout-shift", (e) => !e.hadRecentInput && (out.cls += e.value));
          /*
           * Total Blocking Time: the part of each long task over 50ms. Split at the load
           * event, because only the work before it delays the reader. Afterwards the page
           * is already interactive and the long tasks are the maps starting up in idle time,
           * which Lighthouse's TBT window (first paint to interactive) does not count either.
           */
          const loadEnd = performance.getEntriesByType("navigation")[0]?.loadEventEnd ?? 0;
          out.idle = 0;
          watch("longtask", (e) => {
            const cost = Math.max(0, Math.round(e.duration) - 50);
            if (loadEnd && e.startTime > loadEnd) out.idle += cost;
            else out.blocking += cost;
          });
          const res = performance.getEntriesByType("resource");
          const bytes = (f) => res.filter(f).reduce((a, x) => a + (x.transferSize || 0), 0);
          out.js = bytes((x) => /\.js(\?|$)/.test(x.name));
          out.img = bytes((x) => /\.(jpg|jpeg|png|webp|avif|svg|gif)/.test(x.name));
          out.total = (performance.getEntriesByType("navigation")[0]?.transferSize || 0) + res.reduce((a, x) => a + (x.transferSize || 0), 0);
          setTimeout(() => resolve(out), 600);
        }),
    );
    const kb = (n) => `${Math.round(n / 1024)}KB`;
    rows.push(
      `${route.padEnd(13)} ${label.padEnd(8)} LCP=${String(m.lcp).padStart(5)}ms FCP=${String(m.fcp).padStart(5)}ms TBT=${String(m.blocking).padStart(4)}ms CLS=${m.cls.toFixed(4)}  js=${kb(m.js).padStart(6)} img=${kb(m.img).padStart(6)} total=${kb(m.total).padStart(7)}  (idle work after load: ${m.idle}ms)`,
    );
    if (m.lcp > BUDGET.lcp) problems.push(`${route} ${label} LCP ${m.lcp}ms over ${BUDGET.lcp}ms`);
    if (m.cls > BUDGET.cls) problems.push(`${route} ${label} CLS ${m.cls.toFixed(3)} over ${BUDGET.cls}`);
    if (m.blocking > BUDGET.blocking) problems.push(`${route} ${label} TBT ${m.blocking}ms over ${BUDGET.blocking}ms`);
    await ctx.close();
  }
}
await browser.close();
console.log(rows.join("\n"));
console.log(`\n${problems.join("\n") || "every page inside the Core Web Vitals budget"}`);
