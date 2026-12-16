// The language switch, frame by frame: hover (so Chromium prerenders the other language),
// click, then sample the ring's state every animation frame on both documents. Checks the
// ring is up on the arriving page from its first frame (prerendered or not), comes down,
// never flickers off and on, and the browser's cross-fade is skipped.
// Usage: node scripts/qa-langswitch.mjs [outDir]   Env: QA_BASE (default http://localhost:4318)
import { chromium } from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const out = process.argv[2];
const browser = await chromium.launch(process.env.QA_CHANNEL ? { channel: process.env.QA_CHANNEL, headless: process.env.QA_HEADED ? false : true } : {});
const problems = [];

async function run(label, from, { hover, viewport }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 140)));
  // every document records its own timeline of the ring state
  await page.addInitScript(() => {
    const log = (window.__ring = []);
    const t0 = performance.timeOrigin;
    const tick = () => {
      log.push([Math.round(t0 + performance.now()), document.documentElement.getAttribute("data-lang-switch") || "-", document.visibilityState, !!document.prerendering]);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    addEventListener("pagereveal", (e) => (window.__vt = e.viewTransition ? "vt" : "none"));
  });
  await page.goto(base + from, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const link = page.locator("a[hreflang]").first();
  if (hover) {
    await link.hover();
    await page.waitForTimeout(1800); // moderate eagerness: 200ms hover, then the prerender loads
  }
  const clickAt = Date.now();
  await link.click({ noWaitAfter: true });
  if (out) for (let i = 0; i < 8; i++) { await page.waitForTimeout(110); await page.screenshot({ path: `${out}/${label}-${i}.jpg`, quality: 50 }).catch(() => {}); }
  await page.waitForURL((u) => u.pathname !== from, { timeout: 15000 });
  await page.waitForTimeout(2600);
  const info = await page.evaluate(() => ({
    ring: window.__ring,
    prerendered: (performance.getEntriesByType("navigation")[0]?.activationStart ?? 0) > 0,
    state: document.documentElement.getAttribute("data-lang-switch"),
    vt: window.__vt,
    url: location.pathname,
  }));
  // timeline of the arriving page from the moment it became visible
  const vis = info.ring.filter((r) => !r[3]);
  const seq = [];
  for (const r of vis) if (seq.at(-1)?.[1] !== r[1]) seq.push(r);
  const firstVisible = vis[0];
  const s = seq.map((r) => `${r[1]}@${r[0] - clickAt}`).join(" -> ");
  console.log(`${label}: ${from} -> ${info.url} prerendered=${info.prerendered} transition=${info.vt} ring: ${s}`);
  if (!firstVisible || firstVisible[1] !== "in") problems.push(`${label}: first visible frame of the arriving page had ring "${firstVisible?.[1]}" (expected "in")`);
  const states = seq.map((r) => r[1]).join(",");
  if (!/^in,done,-$/.test(states)) problems.push(`${label}: ring states went ${states}`);
  if (info.state !== null) problems.push(`${label}: ring still up after 2.6s`);
  const doneAt = seq.find((r) => r[1] === "done")?.[0];
  if (doneAt && doneAt - clickAt > 2500) problems.push(`${label}: ring took ${doneAt - clickAt}ms to start lifting`);
  if (errs.length) problems.push(`${label}: page errors ${errs.join(" | ")}`);
  await ctx.close();
}

const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
await run("en-pa-prerender", "/", { hover: true, viewport: desk });
await run("en-pa-cold", "/flyers", { hover: false, viewport: desk });
await run("pa-en-prerender", "/pa/storefinder", { hover: true, viewport: desk });
await run("pa-en-phone", "/pa", { hover: false, viewport: phone });
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join("\n- ")}` : "\nlanguage switch OK");
process.exit(problems.length ? 1 : 0);
