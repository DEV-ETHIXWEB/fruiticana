// The accessibility panel and the website assistant, on the running site:
//  - every setting changes the page, survives a reload and a page change, and "Reset all" undoes it
//  - with the largest text, readable font and wide spacing no page scrolls sideways
//  - the assistant answers, survives a page change, restarts, and says so when data can't load
//  - closing a conversation brings one "are you still there?" bubble with a bell, which can be sent away
//  - the Ethixweb credit is nowhere (or, with QA_CREDIT=1, in the footer and both panels)
//  - phones and tablets: every floating button is at least 44px, none overlap, all sit on screen
//  - on phones the assistant fills the screen, closes from the top, and carries on where it stopped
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
  check(/Yes, Richmond is open at 8 PM/.test(await ask("is it open at 8pm?")), "CHAT forgets which store we were talking about");
  check(/2\.49/.test(await ask("how much is okra")), "CHAT does not find a price on the flyer");
  check(/14 stores/.test(await ask("surey")), "CHAT does not find Surrey from a typo");
  check(/don’t want to guess|outside what I know|don’t have an answer/.test(await ask("what is the capital of france")), "CHAT does not admit what it doesn't know");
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
  await g.waitForTimeout(1400);
  check(/Calgary/.test(await panel(g).locator("[data-message]").last().innerText()), "CHAT nearest store from Calgary is not in Calgary");
  await g.context().close();
  // store list unavailable
  const f = await page();
  await f.addInitScript(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).includes("/api/assistant") ? Promise.reject(new TypeError("offline")) : real(u, o)); });
  await go(f, "/");
  await chatBtn(f).click();
  await panel(f).locator("input").fill("surrey");
  await panel(f).locator("input").press("Enter");
  await f.waitForTimeout(1100);
  check(/can’t load our information/.test(await panel(f).locator("[data-message]").last().innerText()), "CHAT no honest message when its data fails");
  await f.context().close();
}

/** Checking in after a conversation is closed; time is fast-forwarded. */
async function checkIn(lang) {
  const p = await page({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => { window.__buzz = 0; Object.defineProperty(Navigator.prototype, "vibrate", { configurable: true, value: () => ++window.__buzz }); });
  await p.clock.install();
  await p.goto(base + lang, { waitUntil: "load" });
  await p.clock.runFor(2000);
  const bell = p.locator("[data-widget-dock] > button:nth-of-type(2) > span");
  const text = lang ? "ਅਜੇ ਵੀ ਇੱਥੇ" : "still there";
  const bubble = p.locator("[data-widget-dock] > div.widget-panel", { hasText: text });
  check(await bell.count(), `CHECK-IN ${lang} no bell before the assistant is first opened`);
  const openChat = async () => { await chatBtn(p).evaluate((b) => b.click()); await panel(p).locator("input").waitFor(); };
  const shut = async () => { await panel(p).locator("header button").last().evaluate((b) => b.click()); };
  await openChat();
  check(!(await bell.count()), `CHECK-IN ${lang} the bell stays while the chat is open`);
  await shut();
  await p.clock.runFor(60_000);
  check(!(await bubble.count()), `CHECK-IN ${lang} asks although nothing was said`);
  await openChat();
  const say = async (q) => { await panel(p).locator("input").fill(q); await panel(p).locator("form button[type=submit]").evaluate((b) => b.click()); for (let i = 0; i < 20 && (await p.locator("[role=log]").getAttribute("aria-busy")) !== "false"; i++) { await p.clock.runFor(200); await new Promise((r) => setTimeout(r, 60)); } };
  await say("richmond");
  await shut();
  await p.clock.runFor(26_000);
  check(await bubble.count(), `CHECK-IN ${lang} no bubble after a closed conversation`);
  check(await bell.count(), `CHECK-IN ${lang} no bell with the bubble`);
  if ((process.env.QA_BROWSER || "chromium") === "chromium") check((await p.evaluate(() => window.__buzz)) === 1, `CHECK-IN ${lang} phone does not buzz once`);
  const box = await bubble.boundingBox();
  check(box && box.x >= 0 && box.x + box.width <= 390, `CHECK-IN ${lang} bubble leaves the screen`);
  await bubble.locator("button").first().evaluate((b) => b.click());
  await p.clock.runFor(500);
  check((await panel(p).locator("[data-message]").last().innerText()).includes(text), `CHECK-IN ${lang} its question is not in the conversation`);
  // sent away: it does not come back
  await say("kelowna");
  await shut();
  await p.clock.runFor(26_000);
  await bubble.locator("button").last().evaluate((b) => b.click());
  await openChat();
  await say("calgary");
  await shut();
  await p.clock.runFor(120_000);
  check(!(await bubble.count()), `CHECK-IN ${lang} returns after being sent away`);
  await p.context().close();
}

async function credit() {
  const p = await page();
  for (const path of ["/", "/pa"]) {
    await go(p, path);
    await a11yBtn(p).click();
    await panel(p).waitFor();
    await chatBtn(p).click();
    await panel(p).locator("input").waitFor();
    const seen = await p.evaluate(() => [...document.querySelectorAll("a[href='https://www.ethixweb.com']")].map((a) => [a.closest("footer") ? "footer" : a.closest("[role=dialog]") ? "panel" : "?", a.rel, a.querySelector("img").naturalWidth > 0, a.querySelector("img").alt].join()));
    if (process.env.QA_CREDIT !== "1") {
      const text = await p.evaluate(() => /ethixweb/i.test(document.body.innerText) || !!document.querySelector("[src*=ethixweb],[href*=ethixweb]"));
      check(!seen.length && !text, `CREDIT ${path}: still shown`);
      for (const q of ["who made this website", "ethixweb"]) {
        await panel(p).locator("input").fill(q);
        await panel(p).locator("input").press("Enter");
        await p.waitForTimeout(1500);
        const answer = await panel(p).evaluate((el) => el.innerText.replace(/(who made this website|^ethixweb$)/gim, ""));
        check(!/ethixweb/i.test(answer), `CREDIT ${path}: the assistant names the agency for "${q}"`);
      }
      continue;
    }
    check(seen.length === 3 && seen.filter((s) => s.startsWith("panel")).length === 2 && seen.every((s) => /noopener/.test(s) && s.endsWith("true,Ethixweb")), `CREDIT ${path}: ${seen.join(" / ")}`);
  }
  await p.context().close();
}

/** Phones: the assistant covers everything, can be reset and closed from the top, and keeps the conversation. */
async function fullScreen() {
  for (const [width, height, path, full] of [[390, 844, "/", true], [390, 844, "/pa", true], [320, 568, "/flyers", true], [844, 390, "/", true], [768, 1024, "/", false], [1440, 900, "/", false]]) {
    const at = `FULL ${width}x${height} ${path}`;
    const p = await page({ viewport: { width, height }, hasTouch: true });
    await go(p, path);
    await p.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
    await p.waitForTimeout(500);
    await chatBtn(p).tap();
    await panel(p).locator("input").waitFor();
    await p.waitForTimeout(700);
    const look = () =>
      p.evaluate(() => {
        const box = document.querySelector("[data-widget-dock] [role=dialog]:not([hidden])");
        const r = box.getBoundingClientRect();
        const on = [[3, 3], [innerWidth - 3, 3], [3, innerHeight - 3], [innerWidth - 3, innerHeight - 3], [innerWidth / 2, 30]].every(([x, y]) => box.contains(document.elementFromPoint(x, y)));
        const inside = [...box.querySelectorAll("header button, form input, form button")].every((e) => { const b = e.getBoundingClientRect(); return b.width >= 43.9 && b.height >= 43.9 && b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; });
        return { fills: r.x === 0 && r.y === 0 && r.width === innerWidth && Math.abs(r.height - innerHeight) < 1.5 && on, inside, modal: box.ariaModal === "true", locked: document.documentElement.style.overflow === "hidden", inert: document.querySelector("main").inert && document.querySelector(".site-header").inert, wide: document.documentElement.scrollWidth - innerWidth };
      });
    const s = await look();
    for (const k of ["fills", "modal", "locked", "inert"]) check(!!s[k] === full, `${at}: ${k} is ${s[k]}`);
    check(s.inside && s.wide <= 1, `${at}: a control is too small or off screen`);
    const count = () => p.locator("[role=log] [data-message]").count();
    await panel(p).locator("input").fill("richmond hours");
    await panel(p).locator("form button[type=submit]").tap();
    await p.waitForFunction(() => document.querySelector("[role=log]").getAttribute("aria-busy") === "false" && document.querySelectorAll("[role=log] [data-message]").length > 2);
    const said = await count();
    if (full) await p.evaluate(() => scrollTo({ top: 900, behavior: "instant" })); // what an iPhone does when its keyboard opens
    await panel(p).locator("header button").last().tap();
    await p.waitForTimeout(400);
    const back = await p.evaluate(() => ({ shut: !document.querySelector("[data-widget-dock] [role=dialog]:not([hidden])"), free: !document.querySelector("main").inert && !document.querySelector(".site-header").inert && !document.documentElement.style.overflow, y: scrollY, focus: document.activeElement === document.querySelectorAll("[data-widget-dock] > button")[1] }));
    check(back.shut && back.free && back.focus && Math.abs(back.y - 300) < 3, `${at}: closing leaves ${JSON.stringify(back)}`);
    await chatBtn(p).tap();
    await p.waitForTimeout(400);
    check((await count()) === said, `${at}: the conversation is lost on reopening`);
    await panel(p).locator("header button").first().tap();
    await p.waitForTimeout(300);
    check((await count()) === 1 && (await panel(p).count()) === 1, `${at}: reset does not start a new conversation`);
    if (full) {
      // a link in an answer opens its page with the chat out of the way
      await panel(p).locator("input").fill("are you hiring");
      await panel(p).locator("form button[type=submit]").tap();
      const link = panel(p).locator("a[href$='/employment']").first();
      await link.waitFor();
      await link.tap();
      await p.waitForURL("**/employment");
      await p.waitForTimeout(600);
      check(!(await panel(p).count()) && !(await p.evaluate(() => document.querySelector("main").inert || document.documentElement.style.overflow)), `${at}: the chat covers the page it linked to`);
      // the phone's Back button
      await chatBtn(p).tap();
      await p.waitForTimeout(400);
      await p.goBack();
      await p.waitForTimeout(1500);
      check(!(await panel(p).count()) && !(await p.evaluate(() => document.querySelector("main").inert)), `${at}: Back leaves the chat over another page`);
    }
    await p.waitForTimeout(2500);
    await p.context().close();
  }
}

/** What a thumb has to hit on a phone or tablet: big enough, apart from each other, on screen. */
async function thumbs() {
  for (const [width, height] of [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [1023, 700]]) {
    const p = await page({ viewport: { width, height }, hasTouch: true });
    for (const path of ["/", "/pa"]) {
      await go(p, path);
      const at = `THUMB ${width} ${path}`;
      check(await p.evaluate(() => document.querySelector("[data-qa-rail=quick]").inert), `${at}: quick buttons over the hero`);
      await p.evaluate(() => scrollTo({ top: innerHeight * 1.5, behavior: "instant" }));
      await p.waitForTimeout(900);
      const boxes = await p.evaluate(() =>
        [...document.querySelectorAll("[data-qa-rail=quick] a, [data-lang-rail] a, [data-widget-dock] > button, .site-header a[hreflang], [data-nav-toggle]")]
          .map((el) => ({ el, b: el.getBoundingClientRect() }))
          .filter(({ b }) => b.width)
          .map(({ el, b }) => {
            const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            const cut = [...el.querySelectorAll("span")].some((s) => getComputedStyle(s).textOverflow === "ellipsis" && s.scrollWidth > s.clientWidth);
            return { name: (el.getAttribute("aria-label") || el.innerText).trim(), x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height, hit: el.contains(hit), cut };
          }),
      );
      check(boxes.length === 6, `${at}: ${boxes.length} buttons (${boxes.map((b) => b.name).join()})`);
      for (const b of boxes) {
        check(b.w >= 43.9 && b.h >= 43.9, `${at}: "${b.name}" is ${Math.round(b.w)}x${Math.round(b.h)}`);
        check(b.x >= 0 && b.y >= 0 && b.r <= width && b.b <= height, `${at}: "${b.name}" is off screen`);
        check(b.hit, `${at}: "${b.name}" is covered`);
        check(!b.cut, `${at}: "${b.name}" is cut short`);
        for (const o of boxes) if (o !== b) check(o.r + 7 <= b.x || b.r + 7 <= o.x || o.b <= b.y || b.b <= o.y, `${at}: "${b.name}" is too close to "${o.name}"`);
      }
      if (path === "/" && width === 390) {
        // tapped by position: Firefox's driver sometimes waits forever for a page that has long finished loading
        const opens = async (n, to) => {
          const [x, y] = await p.evaluate((i) => { const b = document.querySelectorAll("[data-qa-rail=quick] a")[i].getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, n);
          await p.touchscreen.tap(x, y);
          for (let i = 0; i < 100 && (await p.evaluate(() => location.pathname)) !== to; i++) await new Promise((r) => setTimeout(r, 50));
          check((await p.evaluate(() => location.pathname)) === to, `${at}: tapping a quick button does not open ${to}`);
          await p.waitForTimeout(3000); // leaving at once cancels its preloads, which Safari logs as errors
        };
        await opens(0, "/flyers");
        await go(p, "/");
        await p.evaluate(() => scrollTo({ top: innerHeight * 1.5, behavior: "instant" }));
        await p.waitForTimeout(900);
        await opens(1, "/storefinder");
        await go(p, "/");
      }
      for (let i = 0; i < 3; i++) {
        await p.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
        await p.waitForTimeout(500);
      }
      check(await p.evaluate(() => document.querySelector("[data-qa-rail=quick]").inert), `${at}: quick buttons over the footer`);
    }
    await p.context().close();
  }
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

await Promise.all([settings(), assistant(), checkIn(""), checkIn("/pa"), credit(), thumbs(), fullScreen(), wheel(), ...[[1920, 1000], [1440, 900], [1024, 768], [390, 844], [340, 700]].map(largest)]);
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\naccessibility panel, assistant and scrolling: ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
