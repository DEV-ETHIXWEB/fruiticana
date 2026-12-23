"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "next-sanity";
import { z } from "zod";
import { apiVersion, dataset, isSanityConfigured, projectId } from "@/sanity/env";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getSettings } from "@/lib/content";
import { clientIp, tooMany } from "@/lib/throttle";

export type FormState = { status: "idle" | "success" | "error"; message?: string; fieldErrors?: Record<string, string> };

/* ---------------------------------------------------------------- */
/* Delivery: Resend e-mail and/or a Sanity "submission" document.    */
/* With neither configured, production refuses rather than silently */
/* dropping a customer's message.                                    */
/* ---------------------------------------------------------------- */

const writeClient =
  isSanityConfigured && process.env.SANITY_API_WRITE_TOKEN
    ? createClient({ projectId, dataset, apiVersion, token: process.env.SANITY_API_WRITE_TOKEN, useCdn: false })
    : null;

/*
 * Newsletter sign-ups go to Fruiticana's existing Mailchimp audience, the same list the
 * current site's form posts to, so subscribers keep receiving the weekly specials.
 * Production uses it by default; MAILCHIMP_FORM_URL overrides it ("off" disables it).
 * Development never posts to the real list unless MAILCHIMP_FORM_URL is set explicitly.
 */
const MAILCHIMP_DEFAULT = "https://fruiticana.us14.list-manage.com/subscribe/post?u=3747eafc90754c0ebc3bcdbce&id=dacba6c26b";
const mailchimpUrl = () => {
  const env = process.env.MAILCHIMP_FORM_URL?.trim();
  if (env === "off") return null;
  return env || (process.env.NODE_ENV === "production" ? MAILCHIMP_DEFAULT : null);
};

async function subscribeMailchimp(formUrl: string, email: string, tag?: string) {
  // The embedded-form endpoint has a JSON(P) twin: /subscribe/post-json?...&EMAIL=...&c=<callback>
  const url = new URL(formUrl.replace("/subscribe/post?", "/subscribe/post-json?"));
  url.searchParams.set("EMAIL", email);
  // Mailchimp tag id (Audience > Tags), so a sign-up like the Rajan mango alert can be emailed on its own
  if (tag) url.searchParams.set("tags", tag);
  url.searchParams.set("c", "cb");
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  const body = await res.text();
  const json = JSON.parse(body.slice(body.indexOf("(") + 1, body.lastIndexOf(")"))) as { result: string; msg?: string };
  // Someone already on the list is a success from the shopper's point of view.
  if (json.result !== "success" && !/already subscribed/i.test(json.msg ?? "")) throw new Error(`Mailchimp: ${json.msg ?? json.result}`);
}

type Attachment = { filename: string; content: Buffer; type: string };

/** One line, no control characters: a pasted line break must not reach an e-mail subject or fake another field. */
const oneLine = (s: string) => s.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();

async function deliver(kind: "contact" | "newsletter" | "application", rawSubject: string, rawFields: Record<string, string | undefined>, attachment?: Attachment) {
  const subject = oneLine(rawSubject);
  const fields = Object.fromEntries(Object.entries(rawFields).map(([k, v]) => [k, v && k !== "message" ? oneLine(v) : v]));
  const tasks: Promise<unknown>[] = [];
  // Job applications go to the hiring inbox when one is set (JOBS_TO_EMAIL), else to the usual one.
  const to = (kind === "application" && process.env.JOBS_TO_EMAIL) || process.env.CONTACT_TO_EMAIL;

  const mailchimp = kind === "newsletter" && fields.email ? mailchimpUrl() : null;
  const tag = fields.interest === "Rajan mango alert" ? process.env.MAILCHIMP_MANGO_TAG_ID?.trim() : undefined;
  if (mailchimp && fields.email) tasks.push(subscribeMailchimp(mailchimp, fields.email, tag));

  if (process.env.RESEND_API_KEY && to) {
    const text = Object.entries(fields)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          from: process.env.CONTACT_FROM_EMAIL || "Fruiticana Website <web@fruiticana.com>",
          to: to.split(","),
          reply_to: fields.email,
          subject,
          text,
          ...(attachment && { attachments: [{ filename: attachment.filename, content: attachment.content.toString("base64"), content_type: attachment.type }] }),
        }),
      }).then((r) => {
        if (!r.ok) throw new Error(`Resend ${r.status}`);
      }),
    );
  }

  if (writeClient) {
    // The website reads Sanity without a token, so its dataset is public: anyone can query a
    // document with a plain id. An id with a dot in it is only ever returned to signed-in
    // editors, which is what keeps customers' details private. Never drop the prefix.
    // A résumé is not stored at all (files in Sanity are public by address): it goes by e-mail.
    tasks.push(writeClient.create({ _id: `submission.${randomUUID()}`, _type: "submission", kind, subject, ...fields, resume: attachment && "Attached to the e-mail", submittedAt: new Date().toISOString() }));
  }

  // without e-mail a résumé would be lost, so say so rather than "sent"
  if (attachment && !(process.env.RESEND_API_KEY && to) && process.env.NODE_ENV === "production") throw new Error("Applications need RESEND_API_KEY");
  if (tasks.length === 0) {
    if (process.env.NODE_ENV === "production") throw new Error("No delivery channel configured");
    console.info(`[forms] (dev, not delivered) ${kind}:`, fields, attachment ? `+ ${attachment.filename} (${attachment.content.length} bytes)` : "");
    return;
  }
  await Promise.all(tasks);
}

/* Lightweight bot defence: honeypot + minimum fill time. A bot is told "sent" and learns nothing. */
function isBot(form: FormData) {
  if (String(form.get("company_website") ?? "").length > 0) return true;
  const started = Number(form.get("_t"));
  return !!started && Date.now() - started < 1500;
}
/** More than six sends in ten minutes from one address. Said honestly: it could be a busy store. */
const isFlooding = async () => tooMany("form", clientIp(await headers()), 6);

const flatten = (err: z.ZodError) =>
  Object.fromEntries(err.issues.map((i) => [String(i.path[0]), i.message])) as Record<string, string>;

/* ---------------------------------------------------------------- */

/** Messages in the visitor's language: each form posts a hidden "lang" field. */
const formLang = (form: FormData) => {
  const lang = String(form.get("lang") ?? "");
  return isLocale(lang) ? lang : "en";
};

const newsletterSchema = (t: ReturnType<typeof getDictionary>["forms"]) =>
  z.object({
    email: z.email({ message: t.invalidEmail }),
    region: z.string().max(60).optional(),
  });

export async function subscribe(_: FormState, form: FormData): Promise<FormState> {
  const lang = formLang(form);
  const t = getDictionary(lang).forms;
  const parsed = newsletterSchema(t).safeParse({ email: String(form.get("email") ?? "").trim(), region: form.get("region") ? String(form.get("region")) : undefined });
  if (!parsed.success) return { status: "error", fieldErrors: flatten(parsed.error), message: t.invalidEmail };
  // only known interests are accepted (the field comes from the page)
  const mango = form.get("interest") === "rajan-mango-alert";
  const done = mango ? getDictionary(lang).pages.mangoAlertDone : t.subscribed;
  if (isBot(form)) return { status: "success", message: done };
  if (await isFlooding()) return { status: "error", message: t.subscribeFailed };
  try {
    await deliver("newsletter", mango ? "Rajan mango alert sign-up" : "Newsletter sign-up", {
      email: parsed.data.email,
      region: parsed.data.region,
      interest: mango ? "Rajan mango alert" : undefined,
      language: lang === "pa" ? "Punjabi" : undefined,
    });
    return { status: "success", message: done };
  } catch (e) {
    console.error("[forms] newsletter", e);
    return { status: "error", message: t.subscribeFailed };
  }
}

/** Topic values stay in English: they head the email head office receives. Labels are translated in the form. */
const contactSchema = (t: ReturnType<typeof getDictionary>["forms"]) =>
  z.object({
    name: z.string().trim().min(2, t.nameRequired).max(120),
    email: z.email({ message: t.invalidEmail }),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[\d\s()+.-]*$/, t.phoneDigits)
      .optional()
      .or(z.literal("")),
    store: z.string().max(120).optional(),
    topic: z.enum(["General", "Store feedback", "Product request", "Party & bulk orders", "Careers", "Media & partnerships"]),
    // party & bulk orders only
    eventDate: z.iso.date().optional().or(z.literal("")),
    guests: z.string().trim().regex(/^\d{0,5}$/, t.guestsInvalid).optional(),
    message: z.string().trim().min(10, t.messageTooShort).max(4000),
  });

export async function sendContact(_: FormState, form: FormData): Promise<FormState> {
  const lang = formLang(form);
  const t = getDictionary(lang).forms;
  const raw = Object.fromEntries(["name", "email", "phone", "store", "topic", "eventDate", "guests", "message"].map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = contactSchema(t).safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: flatten(parsed.error), message: t.checkFields };
  if (isBot(form)) return { status: "success", message: t.onItsWay };
  if (await isFlooding()) return { status: "error", message: t.contactFailed };
  try {
    const d = parsed.data;
    await deliver("contact", `[${d.topic}] Website message from ${d.name}`, {
      ...d,
      phone: d.phone || undefined,
      store: d.store || undefined,
      eventDate: d.topic === "Party & bulk orders" ? d.eventDate || undefined : undefined,
      guests: d.topic === "Party & bulk orders" ? d.guests || undefined : undefined,
      // tells head office to reply in Punjabi
      language: lang === "pa" ? "Punjabi" : undefined,
    });
    return { status: "success", message: t.contactSent };
  } catch (e) {
    console.error("[forms] contact", e);
    return { status: "error", message: t.contactFailed };
  }
}

/* ---------------------------------------------------------------- */
/* Job applications: details plus a résumé (PDF or Word, max 3 MB).  */
/* ---------------------------------------------------------------- */

const RESUME_MAX = 3 * 1024 * 1024;
const RESUME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** The file's own first bytes match its extension, so a renamed program or web page is refused. */
async function isRealResume(file: File, ext: string) {
  const head = Buffer.from(await file.slice(0, 1024).arrayBuffer());
  if (ext === "pdf") return head.includes("%PDF-");
  return head.subarray(0, 4).toString("hex") === (ext === "docx" ? "504b0304" : "d0cf11e0");
}

const applySchema = (t: ReturnType<typeof getDictionary>["forms"]) =>
  z.object({
    name: z.string().trim().min(2, t.nameRequired).max(120),
    email: z.email({ message: t.invalidEmail }),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[\d\s()+.-]*$/, t.phoneDigits)
      .optional()
      .or(z.literal("")),
    position: z.string().trim().max(160),
    store: z.string().max(120).optional(),
    message: z.string().trim().max(4000).optional(),
  });

export async function applyJob(_: FormState, form: FormData): Promise<FormState> {
  const lang = formLang(form);
  const dict = getDictionary(lang);
  const t = dict.forms;
  const c = dict.careers;
  const raw = Object.fromEntries(["name", "email", "phone", "position", "store", "message"].map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = applySchema(t).safeParse(raw);
  const fieldErrors: Record<string, string> = parsed.success ? {} : flatten(parsed.error);

  // résumé: required, PDF or Word by extension, content type and content, at most 3 MB
  const file = form.get("resume");
  const ext = file instanceof File ? file.name.split(".").pop()?.toLowerCase() ?? "" : "";
  if (!(file instanceof File) || file.size === 0) fieldErrors.resume = c.resumeRequired;
  else if (!RESUME_TYPES[ext] || (file.type && !Object.values(RESUME_TYPES).includes(file.type))) fieldErrors.resume = c.resumeType;
  else if (file.size > RESUME_MAX) fieldErrors.resume = c.resumeSize;
  else if (!(await isRealResume(file, ext))) fieldErrors.resume = c.resumeType;

  if (!parsed.success || Object.keys(fieldErrors).length) return { status: "error", fieldErrors, message: t.checkFields };
  if (isBot(form)) return { status: "success", message: c.sentBody };
  try {
    if (await isFlooding()) throw new Error("too many applications from one address");
    const d = parsed.data;
    const resume = file as File;
    // a safe file name for the inbox: "Firstname-Lastname-resume.pdf"
    const filename = `${d.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "applicant"}-resume.${ext}`;
    await deliver(
      "application",
      `[Careers] ${d.position || "General application"} from ${d.name}`,
      {
        name: d.name,
        email: d.email,
        phone: d.phone || undefined,
        position: d.position || "General application",
        store: d.store || undefined,
        message: d.message || undefined,
        language: lang === "pa" ? "Punjabi" : undefined,
      },
      { filename, content: Buffer.from(await resume.arrayBuffer()), type: RESUME_TYPES[ext] },
    );
    return { status: "success", message: c.sentBody };
  } catch (e) {
    console.error("[forms] application", e);
    const jobsEmail = (await getSettings().catch(() => null))?.jobsEmail || "jobs@fruiticana.com";
    return { status: "error", message: c.failed(jobsEmail) };
  }
}
