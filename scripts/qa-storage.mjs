// Storage-blocked browsers: the site must work when localStorage and sessionStorage throw.
// Reading `window.localStorage` itself raises a SecurityError under Chrome's "Block all
// cookies", in some in-app browsers and under enterprise policy, and setItem raises
// QuotaExceededError in Safari's private mode. An unguarded call inside render takes the
// whole page down to the error screen, which is how /flyers was once lost for those readers.
// Usage: node scripts/qa-storage.mjs   Env: QA_BASE (default http://localhost:4318)
import * as playwright from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const routes = ["/", "/flyers", "/storefinder", "/contact", "/employment", "/blog", "/pa", "/pa/flyers", "/pa/storefinder"];
const browser = await playwright[process.env.QA_BROWSER || "chromium"].launch({ executablePath: process.env.QA_BROWSER_PATH });
const problems = [];

for (const route of routes) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(`PAGEERROR ${e.message.slice(0, 140)}`));
  page.on("console", (m) => m.type() === "error" && errs.push(`CONSOLE ${m.text().slice(0, 140)}`));
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { get: boom, configurable: true });
    Object.defineProperty(window, "sessionStorage", { get: boom, configurable: true });
  });
  await page.goto(base + route, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2200);
  const state = await page.evaluate(() => ({
    errorScreen: /something went wrong|ਗੜਬੜ ਹੋ ਗਈ/i.test(document.body.innerText),
    words: document.body.innerText.trim().length,
  }));
  if (state.errorScreen) problems.push(`${route} ERROR-SCREEN (page fell into the error boundary)`);
  if (state.words < 400) problems.push(`${route} THIN ${state.words} characters of text`);
  errs.forEach((e) => problems.push(`${route} ${e}`));
  await ctx.close();
}
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\n${routes.length} pages with storage blocked, ${problems.length} problems`);
