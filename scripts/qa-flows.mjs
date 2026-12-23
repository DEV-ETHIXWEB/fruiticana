// The journeys a shopper actually takes, driven end to end: form validation, the store
// locator's filters and searches, the language switch, and the full-screen flyer reader.
// Deliberately rough on them (double submits, rapid filter clicks) to shake out races.
// Usage: node scripts/qa-flows.mjs   Env: QA_BASE (default http://localhost:4318)
import * as playwright from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const browser = await playwright[process.env.QA_BROWSER || "chromium"].launch({ executablePath: process.env.QA_BROWSER_PATH });
const problems = [];
const check = (ok, message) => !ok && problems.push(message);

/* Contact form: bad input is caught, named in the page, and a double submit is harmless. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
  await page.goto(base + "/contact", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  await page.fill("#name", "A");
  await page.fill("#email", "not-an-email");
  await page.fill("#message", "short");
  const send = page.getByRole("button", { name: /send|sending/i }).first();
  await send.click();
  await send.click({ force: true }).catch(() => {});
  await page.waitForTimeout(2500);
  const invalid = await page.evaluate(() => [...document.querySelectorAll('[aria-invalid="true"]')].map((x) => x.id).sort());
  check(invalid.join() === "email,message,name", `CONTACT expected name, email and message to be flagged, got ${JSON.stringify(invalid)}`);
  check(!errs.length, `CONTACT page errors: ${errs.join(" | ")}`);
  await ctx.close();
}

/* Store locator: filters, text search, postal codes, the empty state and Clear. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 120)));
  await page.goto(base + "/storefinder", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const shown = async () => Number((await page.getByRole("list", { name: /store/i }).first().getAttribute("aria-label"))?.match(/\d+/)?.[0] ?? -1);
  const all = await shown();
  check(all > 0, `LOCATOR no stores listed on arrival (${all})`);
  const chips = page.locator('[role="group"] button');
  const n = await chips.count();
  for (let i = 0; i < Math.min(n, 8); i++) await chips.nth(i).click({ noWaitAfter: true });
  await page.waitForTimeout(1200);
  check((await shown()) > 0, "LOCATOR rapid city filtering left the list empty");
  await chips.nth(0).click();
  await page.waitForTimeout(400);
  // An area code cannot be placed on a map, so it filters by text instead of offering "find nearby".
  await page.fill("#store-q", "V3W");
  await page.waitForTimeout(700);
  check((await shown()) > 0, 'LOCATOR area code "V3W" matched no stores');
  check((await page.getByRole("button", { name: /find nearby/i }).count()) === 0, 'LOCATOR area code "V3W" offered "find nearby", which cannot resolve');
  await page.fill("#store-q", "V6B 1A1");
  await page.waitForTimeout(700);
  check((await page.getByRole("button", { name: /find nearby/i }).count()) === 1, 'LOCATOR full postal code did not offer "find nearby"');
  await page.fill("#store-q", "zzzzqqq");
  await page.waitForTimeout(700);
  check((await page.getByText(/no stores match/i).count()) === 1, "LOCATOR nonsense search showed no empty state");
  await page.getByRole("button", { name: /^clear$/i }).first().click();
  await page.waitForTimeout(700);
  check((await shown()) === all, `LOCATOR Clear did not restore the full list (${await shown()} of ${all})`);
  check(!errs.length, `LOCATOR errors: ${errs.join(" | ")}`);
  await ctx.close();
}

/* Language switch, both ways: the right URL, and the ring cleared off the finished page. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
  await page.goto(base + "/storefinder", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  await page.locator("a[hreflang='pa-CA']").first().click();
  await page.waitForURL(/\/pa\//, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2600);
  check(/\/pa\/storefinder$/.test(page.url()), `LANG en to pa landed on ${page.url()}`);
  check((await page.evaluate(() => document.documentElement.getAttribute("data-lang-switch"))) === null, "LANG the loading ring was still up on the Punjabi page");
  await page.locator("a[hreflang='en-CA']").first().click();
  await page.waitForURL((u) => !/\/pa(\/|$)/.test(new URL(u).pathname), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2600);
  check(/\/storefinder$/.test(page.url()), `LANG pa to en landed on ${page.url()}`);
  check((await page.evaluate(() => document.documentElement.getAttribute("data-lang-switch"))) === null, "LANG the loading ring was still up on the English page");
  check(!errs.length, `LANG errors: ${errs.join(" | ")}`);
  await ctx.close();
}

/* Flyer reader: opens, zooms from the keyboard, and gives the page back on Escape. */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
  await page.goto(base + "/flyers", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: /full screen/i }).first().click();
  await page.waitForTimeout(1000);
  check((await page.getByRole("dialog").count()) === 1, "FLYER the reader did not open");
  const zoom = () => page.evaluate(() => document.querySelector('[aria-live="polite"][aria-label*="oom"]')?.textContent?.trim());
  await page.keyboard.press("+");
  await page.keyboard.press("+");
  await page.waitForTimeout(500);
  check((await zoom()) !== "100%", `FLYER "+" did not zoom in (still ${await zoom()})`);
  await page.keyboard.press("0");
  await page.waitForTimeout(400);
  check((await zoom()) === "100%", `FLYER "0" did not reset the zoom (${await zoom()})`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  check((await page.getByRole("dialog").count()) === 0, "FLYER Escape did not close the reader");
  check(!errs.length, `FLYER errors: ${errs.join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\n4 journeys (contact form, store locator, language switch, flyer reader), ${problems.length} problems`);
