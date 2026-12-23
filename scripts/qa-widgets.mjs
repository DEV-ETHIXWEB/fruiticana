// The accessibility panel and the website assistant, on the running site:
//  - every setting changes the page, survives a reload and a page change, and "Reset all" undoes it
//  - with the largest text, readable font and wide spacing no page scrolls sideways
//  - the assistant answers, survives a page change, restarts, and says so when data can't load
//  - keyboard: opening moves focus in, Escape closes and hands focus back
//  - scrolling is native: one wheel notch lands at once
// Usage: node scripts/qa-widgets.mjs   Env: QA_BASE (default http://localhost:4318)
import * as playwright from "playwright";

const base = process.env.QA_BASE || "http://localhost:4318";
const browser = await playwright[process.env.QA_BROWSER || "chromium"].launch({ executablePath: process.env.QA_BROWSER_PATH });
const problems = [];
const check = (ok, what) => ok || problems.push(what);
const page = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => problems.push(`PAGEERROR ${e.message.slice(0, 120)}`));
  return p;
};
const go = async (p, path) => {
  await p.goto(base + path, { waitUntil: "load" });
  await p.waitForTimeout(1200);
};
const a11yBtn = (p) => p.locator("[data-widget-dock] > button").nth(0);
const chatBtn = (p) => p.locator("[data-widget-dock] > button").nth(1);
const panel = (p) => p.locator("[data-widget-dock] [role=dialog]:not([hidden])");

async function settings() {
  const p = await page();
  await go(p, "/");
  await a11yBtn(p).click();
  await panel(p).waitFor();
  check(await p.evaluate(() => !!document.activeElement.closest("[role=dialog]")), "A11Y opening does not move focus into the panel");
  await panel(p).getByRole("button", { name: "Larger text" }).click();
  for (const b of await panel(p).locator("button[aria-pressed]").all()) await b.click();
  const probe = () =>
    p.evaluate(() => {
      const cs = (s) => getComputedStyle(document.querySelector(s));
      return {
        size: cs("html").fontSize, ink: cs("html").getPropertyValue("--color-ink-soft").trim(), font: cs("main p:not(.font-display):not(.eyebrow)").fontFamily.slice(0, 24), line: parseFloat(cs("main p:not(.font-display):not(.eyebrow)").lineHeight) / parseFloat(cs("main p:not(.font-display):not(.eyebrow)").fontSize),
        link: cs("main a").textDecorationLine, cursor: cs("main").cursor.startsWith("url"), guide: !!document.querySelector("[data-reading-guide]"),
        moving: document.getAnimations().filter((x) => x.playState === "running" && x.effect?.getComputedTiming().iterations === Infinity).length, video: [...document.querySelectorAll("video")].some((v) => !v.paused),
      };
    });
  const want = (s, when) => {
    check(s.size === "18px", `A11Y ${when}: text size ${s.size}`);
    check(/^#0+$/.test(s.ink), `A11Y ${when}: contrast ${s.ink}`);
    check(/atkinson/i.test(s.font), `A11Y ${when}: font ${s.font}`);
    check(s.line > 1.85, `A11Y ${when}: line height ${s.line}`);
    check(s.link === "underline", `A11Y ${when}: links ${s.link}`);
    check(s.cursor && s.guide, `A11Y ${when}: cursor ${s.cursor} guide ${s.guide}`);
    check(!s.moving && !s.video, `A11Y ${when}: still moving (${s.moving} animations, video ${s.video})`);
  };
  await p.waitForTimeout(500);
  want(await probe(), "after choosing");
  await p.reload({ waitUntil: "load" });
  await p.waitForTimeout(2500);
  want(await probe(), "after reload");
  await p.keyboard.press("Escape");
  await p.locator("footer a[href='/contact']").first().click();
  await p.waitForURL("**/contact");
  await p.waitForTimeout(800);
  want(await probe(), "on the next page");
  // nothing hidden by a scroll reveal may stay hidden once motion is off
  const hidden = await p.evaluate(() => [...document.querySelectorAll("main *")].filter((e) => e.style.opacity === "0").length);
  check(!hidden, `A11Y ${hidden} blocks stay invisible with motion stopped`);
  await a11yBtn(p).click();
  await panel(p).getByRole("button", { name: "Reset all" }).click();
  const left = await p.evaluate(() => [...document.documentElement.attributes].map((x) => x.name).filter((n) => n.startsWith("data-a11y")));
  check(!left.length, `A11Y reset leaves ${left}`);
  await p.keyboard.press("Escape");
  check(!(await panel(p).count()), "A11Y Escape does not close the panel");
  check(await a11yBtn(p).evaluate((b) => b === document.activeElement), "A11Y focus is not handed back to the button");
  await p.context().close();
}

const routes = ["/", "/storefinder", "/flyers", "/contact", "/employment", "/indican", "/our-company", "/blog", "/mangoes", "/events", "/privacy", "/storefinder/newton-72nd", "/pa", "/pa/storefinder", "/pa/contact"];
async function largest([width, height]) {
  const p = await page({ viewport: { width, height } });
  await p.addInitScript(() => localStorage.setItem("fr-a11y", JSON.stringify({ text: 3, spacing: true, font: true, motion: true })));
  for (const r of routes) {
    await go(p, r);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 1, `LARGEST TEXT ${width} ${r} scrolls sideways by ${wide}px`);
    const cut = await p.evaluate(() => {
      const els = [...document.querySelectorAll("header a, header button")].filter((e) => e.checkVisibility() && !e.closest("[data-skip-link]") && !e.matches("[data-skip-link]")).map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => b.width > 1);
      const off = els.filter(([, b]) => b.right > innerWidth + 1 || b.left < -1).length;
      let clash = 0;
      els.forEach(([a, x], i) => els.slice(i + 1).forEach(([b, y]) => { if (!a.contains(b) && !b.contains(a) && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) clash++; }));
      return { off, clash };
    });
    if (r === "/" || r === "/pa") check(!cut.off && !cut.clash, `LARGEST TEXT ${width} ${r} header: ${cut.off} off screen, ${cut.clash} overlapping`);
  }
  await go(p, "/");
  if (width < 1920) {
    await p.evaluate(() => document.querySelector("[data-nav-toggle]").click());
    await p.waitForTimeout(400);
    check(await p.evaluate(() => !!document.querySelector("#mobile-menu a")?.checkVisibility()), `LARGEST TEXT ${width} the menu button does not open the menu`);
  }
  await p.context().close();
}

async function assistant() {
  const p = await page();
  await go(p, "/");
  await chatBtn(p).click();
  const box = panel(p).locator("input");
  await box.waitFor();
  check(await box.evaluate((i) => i === document.activeElement), "CHAT opening does not focus the question field");
  const ask = async (q) => { await box.fill(q); await box.press("Enter"); await p.waitForFunction(() => document.querySelector("[role=log]")?.getAttribute("aria-busy") === "false"); await p.waitForTimeout(150); return panel(p).locator("[data-message]").last().innerText(); };
  check(/Richmond/.test(await ask("richmond hours")), "CHAT does not find Richmond");
  check(/14 stores/.test(await ask("surey")), "CHAT does not find Surrey from a typo");
  check(/don’t have an answer/.test(await ask("what is the capital of france")), "CHAT does not admit what it doesn't know");
  await ask("<img src=x onerror=alert(1)>");
  check(!(await panel(p).locator("img[src='x']").count()), "CHAT renders typed HTML");
  const n = await panel(p).locator("[data-message]").count();
  await p.locator("header a[href='/contact']").first().click();
  await p.waitForURL("**/contact");
  check((await panel(p).locator("[data-message]").count()) === n, "CHAT conversation is lost on a page change");
  await p.evaluate(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).includes("/api/geocode") ? Promise.resolve(Response.json({ lat: 49.13, lng: -122.86, label: "V3W 4H7" })) : real(u, o)); });
  check(/closest stores to V3W 4H7/.test(await ask("v3w4h7")), "CHAT postal code gives no closest stores");
  await panel(p).getByRole("button", { name: "Start again" }).click();
  check((await panel(p).locator("[data-message]").count()) === 1, "CHAT restart keeps old messages");
  await p.keyboard.press("Escape");
  check(await chatBtn(p).evaluate((b) => b === document.activeElement), "CHAT focus is not handed back to the button");
  await p.context().close();
  // location shared
  const g = await page({ permissions: ["geolocation"], geolocation: { latitude: 51.05, longitude: -114.07 }, viewport: { width: 390, height: 844 } });
  await go(g, "/");
  await chatBtn(g).click();
  await panel(g).getByRole("button", { name: "Find my nearest store" }).click();
  await panel(g).getByRole("button", { name: "Use my location" }).click();
  await g.waitForTimeout(900);
  check(/Calgary/.test(await panel(g).locator("[data-message]").last().innerText()), "CHAT nearest store from Calgary is not in Calgary");
  await g.context().close();
  // store list unavailable
  const f = await page();
  await f.addInitScript(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).includes("/api/stores") ? Promise.reject(new TypeError("offline")) : real(u, o)); });
  await go(f, "/");
  await chatBtn(f).click();
  await panel(f).locator("input").fill("surrey");
  await panel(f).locator("input").press("Enter");
  await f.waitForTimeout(700);
  check(/can’t load the store list/.test(await panel(f).locator("[data-message]").last().innerText()), "CHAT no honest message when the store list fails");
  await f.context().close();
}

async function wheel() {
  const p = await page();
  await go(p, "/");
  await p.mouse.move(700, 500);
  await p.evaluate(() => {
    window.__s = [];
    let t0 = 0;
    addEventListener("wheel", () => (t0 ||= performance.now()), { passive: true, capture: true });
    const f = () => { if (t0) window.__s.push([performance.now() - t0, scrollY]); requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await p.mouse.wheel(0, 400);
  await p.waitForTimeout(1200);
  const [end, ms] = await p.evaluate(() => { const e = window.__s.at(-1)[1]; return [e, Math.round(window.__s.find((x) => x[1] >= e * 0.99)[0])]; });
  console.log(`one wheel notch: ${end}px in ${ms}ms`);
  check(end === 400 && ms < 250, `SCROLL a wheel notch takes ${ms}ms to land (${end} of 400px)`);
  await p.context().close();
}

await Promise.all([settings(), assistant(), wheel(), ...[[1920, 1000], [1440, 900], [1024, 768], [390, 844], [340, 700]].map(largest)]);
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\naccessibility panel, assistant and scrolling: ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
