// Attacks the running production build the way an outsider would, and checks each one fails:
// headers, open redirects, exposed files, secrets in the browser bundle, API abuse, reflected and
// stored script, forged cross-site form posts, header injection, disguised uploads, flooding.
// Start a server with nothing real behind it, then run this:
//   QA_OUTBOX=/tmp/outbox NODE_OPTIONS="--import ./scripts/mock-services.mjs" RESEND_API_KEY=test CONTACT_TO_EMAIL=test@example.com npx next start -p 4319
//   QA_BASE=http://localhost:4319 QA_OUTBOX=/tmp/outbox node scripts/qa-security.mjs
import { readdirSync, readFileSync, existsSync } from "node:fs";
import http from "node:http";
import { chromium } from "playwright";

const base = process.env.QA_BASE || "http://localhost:4319";
const outbox = process.env.QA_OUTBOX;
if (!/^http:\/\/localhost:/.test(base) || !outbox) throw new Error("Only for a local server started with mock-services.mjs and QA_OUTBOX");
const problems = [];
let checks = 0;
const check = (ok, what) => { checks++; if (!ok) problems.push(what); };
const get = (path, init) => fetch(base + path, { redirect: "manual", ...init });
/** node:http sends the path exactly as written; fetch would tidy it first. */
const rawGet = (path) => new Promise((done) => http.get({ host: "localhost", port: new URL(base).port, path }, (r) => { r.resume(); done({ status: r.statusCode, location: r.headers.location ?? "" }); }));

/* headers */
for (const path of ["/", "/pa", "/flyers", "/contact", "/api/assistant/en", "/studio", "/nothing-here"]) {
  const h = (await get(path)).headers;
  check(h.get("x-content-type-options") === "nosniff", `HEADER ${path} nosniff`);
  check(h.get("x-frame-options") === "SAMEORIGIN", `HEADER ${path} x-frame-options`);
  check(/max-age=\d{8}/.test(h.get("strict-transport-security") ?? ""), `HEADER ${path} hsts`);
  check(h.get("cross-origin-opener-policy"), `HEADER ${path} opener policy`);
  check(/frame-ancestors 'self'/.test(h.get("content-security-policy") ?? ""), `HEADER ${path} csp`);
  if (path !== "/studio") check(!/unsafe-eval|\*/.test(h.get("content-security-policy")), `HEADER ${path} csp too loose`);
  check(!h.get("x-powered-by"), `HEADER ${path} reveals the framework`);
}

/* redirects never leave the site */
for (const path of ["/en//evil.com", "/en///evil.com", "//EVIL.com", "/PA//Evil.com", "/en/\\evil.com", "/en/%5cevil.com", "/en/%2f%2fevil.com", "/%2F%2FEVIL.com", "/EN/%09/Evil.com", "/en/@evil.com"]) {
  const { location } = await rawGet(path);
  check(!location || new URL(location, base).origin === base, `REDIRECT ${path} -> ${location}`);
}

/* files that must not be served */
for (const path of ["/.env", "/.env.local", "/.git/config", "/package.json", "/next.config.ts", "/src/app/actions.ts", "/.next/server/server-reference-manifest.json", "/_next/../package.json", "/images/../../package.json", "/images/%2e%2e/%2e%2e/package.json"])
  check((await rawGet(path)).status >= 300, `FILE ${path} is served`);

/* the browser bundle: no secret names, no source maps */
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : `${d}/${e.name}`));
for (const f of walk(".next/static")) {
  check(!f.endsWith(".map"), `BUNDLE source map ${f}`);
  if (f.endsWith(".js")) check(!/RESEND_API_KEY|SANITY_API_WRITE_TOKEN|SANITY_REVALIDATE_SECRET|list-manage\.com\/subscribe/.test(readFileSync(f, "utf8")), `BUNDLE server setting named in ${f}`);
}

/* APIs */
for (const bad of ["", "abc", "http://169.254.169.254/", "V3W4H7&q=x", "V3W 4H7\r\nX: y", "'; DROP TABLE", "<script>", "A".repeat(5000)])
  check((await get(`/api/geocode?postal=${encodeURIComponent(bad)}`)).status === 400, `API geocode accepts ${JSON.stringify(bad.slice(0, 30))}`);
let last;
for (let i = 0; i < 45; i++) last = (await get("/api/geocode?postal=V3W4H7", { headers: { "x-forwarded-for": "203.0.113.9" } })).status;
check(last === 429, `API geocode never says stop (${last})`);
check((await get("/api/geocode?postal=V3W4H7", { headers: { "x-forwarded-for": "203.0.113.10" } })).status === 200, "API geocode blocks other visitors too");
for (const headers of [{}, { "sanity-webhook-signature": "t=1,v1=forged" }])
  check((await get("/api/revalidate", { method: "POST", body: '{"_type":"store"}', headers })).status >= 400, "API revalidate accepts an unsigned call");
check((await get("/api/revalidate")).status === 405, "API revalidate answers GET");
/* the assistant's data: only fields already shown on the pages, in the two languages and no other */
const allowed = new Set(("stores slug name street locality province postalCode phone lat lng opens closes flyerRegion isHeadOffice contact email jobsEmail founded presidentName presidentTitle whatsappUrl socials label href delivery announcement " +
  "flyers region validFrom validTo specials price pa events id title start end location description promos kicker dates body startsOn endsOn ctaLabel ctaHref jobs store type highlights passages text").split(" "));
const keys = (v) => (Array.isArray(v) ? v.flatMap(keys) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
for (const lang of ["en", "pa"]) {
  const extra = new Set(keys(await (await get(`/api/assistant/${lang}`)).json()).filter((k) => !allowed.has(k)));
  check(!extra.size, `API assistant ${lang} exposes ${[...extra]}`);
}
for (const path of ["/api/assistant/fr", "/api/assistant/..%2f..%2fpackage.json", "/api/assistant/__proto__", "/share/en/nope.png", "/share/fr/richmond.png", "/share/en/..%2f..%2fpackage.json"]) check((await rawGet(path)).status >= 400, `API ${path} is answered`);

/* the CMS inbox: ids with a dot are private in Sanity, plain ids are public */
const actions = readFileSync("src/app/actions.ts", "utf8");
check(/_id: `submission\.\$\{randomUUID\(\)\}`/.test(actions) && !/assets\.upload/.test(actions), "CMS submissions or résumés would be publicly readable");

/* in the browser */
const browser = await chromium.launch();
const open = async (path, ip) => {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
  const page = await ctx.newPage();
  page.on("dialog", (d) => { problems.push(`SCRIPT ran on ${path}`); d.dismiss(); });
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(1700); // the forms ignore anything sent within 1.5s
  return page;
};
const mail = () => (existsSync(outbox) ? readFileSync(outbox, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

const xss = encodeURIComponent('"><img src=x onerror=alert(1)><script>alert(1)</script>');
await Promise.all(["/storefinder?q=", "/storefinder?city=", "/contact?topic=", "/contact?store=", "/employment?position=", "/flyers?region=", "/blog?q="].map(async (p, i) => {
  const page = await open(p + xss, `198.51.100.${i}`);
  check(!(await page.locator("img[src='x']").count()), `SCRIPT ${p} writes the address into the page`);
  await page.context().close();
}));

/** Fills the form that holds a message box or résumé, posts it, returns what the page then says. */
const fill = async (page, v) => {
  const form = page.locator("main form").filter({ has: page.locator("[name=message]") }).first();
  await form.evaluate((f, values) => {
    for (const [k, value] of Object.entries(values)) {
      let el = f.querySelector(`[name="${k}"]`);
      // a text box drops line breaks; an attacker's own request would not
      if (el.tagName === "INPUT" && /[\r\n]/.test(value)) { const area = document.createElement("textarea"); area.name = k; el.replaceWith(area); el = area; }
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
      Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    f.noValidate = true;
  }, v);
  return form;
};
const send = async (page, form) => {
  const done = page.waitForResponse((r) => r.request().method() === "POST");
  await form.evaluate((f) => f.requestSubmit());
  const res = await done;
  // a post made before the page is interactive reloads it: the outcome is then in the new page
  const body = await res.text().catch(async () => { await page.waitForLoadState("load"); return (await page.content()).replaceAll('\\"', '"'); });
  return { body, req: res.request() };
};

{ // injected line breaks and markup
  const page = await open("/contact", "192.0.2.1");
  const r = await send(page, await fill(page, { name: "Eve\r\nBcc: all@example.com", email: "eve@example.com", phone: "604 555 0100", message: "<script>alert(1)</script> hello there" }));
  const m = mail().at(-1);
  check(m && !/[\r\n]/.test(m.subject) && !/^Bcc:/m.test(m.text) && !m.html && m.to.length === 1, `FORM line breaks reach the e-mail: ${JSON.stringify(m)?.slice(0, 200)}`);

  // the same request forged from another website
  const h = await r.req.allHeaders();
  const before = mail().length;
  const forged = await new Promise((done) => {
    const q = http.request(`${base}/contact`, { method: "POST", headers: { ...Object.fromEntries(Object.entries(h).filter(([k]) => !k.startsWith(":") && k !== "content-length")), origin: "https://evil.example" } }, (x) => { x.resume(); done(x.statusCode); });
    q.end(r.req.postDataBuffer() ?? "");
  });
  check(forged >= 400 && mail().length === before, `FORM accepts a post from another website (${forged})`);
  await page.context().close();
}
{ // bots
  const page = await open("/contact", "192.0.2.2");
  const before = mail().length;
  await send(page, await fill(page, { name: "Bot", email: "bot@example.com", message: "buy my things now", company_website: "http://spam.example" }));
  check(mail().length === before, "FORM honeypot lets a bot through");
  await page.context().close();
}
{ // flooding, told honestly
  const before = mail().length;
  let told = "";
  for (let i = 0; i < 8; i++) {
    const page = await open("/contact", "192.0.2.3");
    await send(page, await fill(page, { name: "Flood", email: "f@example.com", message: `message number ${i}` }));
    if (i === 7) told = await page.getByText(/Something went wrong sending your message/).first().waitFor({ timeout: 5000 }).then(() => "yes", () => "no");
    await page.context().close();
  }
  check(mail().length - before === 6, `FORM flooding: ${mail().length - before} of 8 delivered, wanted 6`);
  check(told === "yes", "FORM flooding: the visitor is not told their message was not sent");
}
{ // uploads
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
  const files = [
    ["a program renamed to .pdf", { name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ\x90\x00 this program cannot be run") }, false],
    ["a web page renamed to .docx", { name: "cv.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("<html><script>alert(1)</script>") }, false],
    ["a .html file", { name: "cv.html", mimeType: "text/html", buffer: Buffer.from("<html>") }, false],
    ["a .pdf.exe file", { name: "cv.pdf.exe", mimeType: "application/pdf", buffer: pdf }, false],
    ["a real PDF with a path in its name", { name: "../../etc/passwd.pdf", mimeType: "application/pdf", buffer: pdf }, true],
  ];
  for (const [i, [what, file, good]] of files.entries()) {
    const page = await open("/employment", `192.0.2.${10 + i}`);
    const before = mail().length;
    const form = await fill(page, { name: "Ann ../Smith", email: "ann@example.com" });
    await form.locator("[name=resume]").setInputFiles(file);
    const hasFile = await form.locator("[name=resume]").evaluate((el) => el.files.length);
    // the page itself may refuse the file first; the server must refuse it too, so hand it over directly
    if (!hasFile) await form.evaluate((f, x) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(x.bytes)], x.name, { type: x.type })); f.querySelector("[name=resume]").files = d.files; }, { bytes: [...file.buffer], name: file.name, type: file.mimeType });
    const r = await send(page, form).catch((e) => ({ body: String(e).slice(0, 100) }));
    check(mail().length - before === (good ? 1 : 0), `UPLOAD ${what}: ${mail().length - before} delivered, wanted ${good ? 1 : 0} ${good ? r.body.slice(0, 200) : ""}`);
    if (good) check(mail().at(-1).attachments?.[0].filename === "Ann-Smith-resume.pdf", `UPLOAD file name kept: ${mail().at(-1).attachments?.[0].filename}`);
    await page.context().close();
  }
}
await browser.close();
console.log(problems.join("\n") || "no problems");
console.log(`\n${checks} security checks, ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
