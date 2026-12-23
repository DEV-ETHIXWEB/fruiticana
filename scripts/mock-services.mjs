// Stand-ins for Resend, Mailchimp and the postal code service, so security tests send nothing real.
// Loaded into the test server by NODE_OPTIONS="--import ./scripts/mock-services.mjs"; e-mails land in $QA_OUTBOX, one per line.
import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (url.startsWith("https://api.resend.com/")) {
    appendFileSync(process.env.QA_OUTBOX, `${init.body}\n`);
    return Response.json({ id: "test" });
  }
  if (url.includes("nominatim.openstreetmap.org")) return Response.json([{ lat: "49.13", lon: "-122.86", display_name: "test" }]);
  if (url.includes("list-manage.com")) return new Response('cb({"result":"success"})');
  return real(input, init);
};
