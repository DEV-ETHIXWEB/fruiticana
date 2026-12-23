// Accessibility behaviour that only shows up in a real browser: whether a reader who asked
// for less motion actually gets it, and whether the overlays keep focus where it belongs.
// The CSS rule in globals.css reaches CSS animations only, and Motion's reducedMotion="user"
// holds transforms and size but not clip-path, so both need checking on the running page.
// Usage: node scripts/qa-a11y.mjs   Env: QA_BASE (default http://localhost:4318)
import * as playwright from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const browser = await playwright[process.env.QA_BROWSER || "chromium"].launch({ executablePath: process.env.QA_BROWSER_PATH });
const problems = [];

/* 1. Reduced motion: the mobile menu must appear, not sweep across the screen. */
{
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: /menu/i }).first().click();
  await page.waitForTimeout(60);
  const clip = () => page.evaluate(() => getComputedStyle(document.getElementById("mobile-menu")).clipPath);
  const early = await clip();
  await page.waitForTimeout(900);
  if (early !== (await clip())) problems.push(`REDUCED-MOTION the mobile menu still animates its clip-path (${early} -> settled)`);
  await ctx.close();
}

/* 2. Mobile menu: the page behind it is inert, so tabbing cannot reach it. */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: /menu/i }).first().click();
  await page.waitForTimeout(1200);
  const escaped = [];
  for (let i = 0; i < 26; i++) {
    await page.keyboard.press("Tab");
    const where = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return null;
      if (a.closest("#mobile-menu") || a.closest("header")) return null;
      return `${a.tagName.toLowerCase()}:${(a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 30)}`;
    });
    if (where) escaped.push(where);
  }
  if (escaped.length) problems.push(`MOBILE-MENU focus reached the page behind it: ${[...new Set(escaped)].join(", ")}`);
  await ctx.close();
}

/* 3. Flyer reader: focus cycles inside the dialog, skipping disabled controls. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/flyers", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: /full screen/i }).first().click();
  await page.waitForTimeout(1100);
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(key);
      const out = await page.evaluate(() => (document.activeElement?.closest('[role="dialog"]') ? null : document.activeElement?.tagName.toLowerCase() ?? "none"));
      if (out) {
        problems.push(`FLYER-READER ${key} escaped the dialog at step ${i + 1} (landed on ${out})`);
        break;
      }
    }
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  if (await page.getByRole("dialog").count()) problems.push("FLYER-READER Escape did not close it");
  if (await page.evaluate(() => document.documentElement.style.overflow)) problems.push("FLYER-READER left the page scroll locked");
  await ctx.close();
}
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\n3 checks (reduced motion, menu focus, flyer reader), ${problems.length} problems`);
