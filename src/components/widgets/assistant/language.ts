/*
 * How the assistant reads: spelling, slang, romanised Punjabi and Gurmukhi, down to words
 * the rest of the engine can compare. No dictionary service, just the way shoppers type.
 */

/** Texting shorthand, one word each. */
const SHORT: Record<string, string> = {
  u: "you", ur: "your", r: "are", n: "and", pls: "please", plz: "please", plzz: "please", thnx: "thanks", thanx: "thanks", tnx: "thanks", ty: "thanks", tysm: "thanks", tq: "thanks",
  wat: "what", wht: "what", wut: "what", whats: "what is", wats: "what is", wheres: "where is", whens: "when is", hows: "how is", whos: "who is", whr: "where", wen: "when", hw: "how",
  hrs: "hours", hr: "hours", tmrw: "tomorrow", tmr: "tomorrow", tmrow: "tomorrow", tomorow: "tomorrow", "2day": "today", "2nite": "tonight", rn: "right now", abt: "about", addy: "address", ph: "phone",
  gimme: "give me", lemme: "let me", wanna: "want to", gonna: "going to", gotta: "got to", dont: "do not", cant: "can not", im: "i am", ive: "i have", ill: "i will", youre: "you are", theres: "there is", ya: "you", yall: "you",
  veg: "vegetables", veggies: "vegetables", veggie: "vegetables", vegs: "vegetables", sabji: "vegetables", sabzi: "vegetables", fruits: "fruit", xmas: "christmas", bday: "birthday",
  sunday: "sunday", sun: "sunday", mon: "monday", tue: "tuesday", tues: "tuesday", wed: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday",
};

/** Lower case, accents and punctuation gone, "72nd" as "72", "heyyyy" as "hey"; Gurmukhi vowel signs are kept. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/(\d+)(st|nd|rd|th)\b/g, "$1")
    .replace(/[’'`]/g, "")
    .replace(/([a-z])\1{2,}/g, "$1")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\bvitamin ([a-z])\b/g, "vitamin$1")
    .trim();

/** normalize, with shorthand written out ("wats ur hrs" becomes "what is your hours"). */
export const read = (s: string) =>
  normalize(s)
    .split(" ")
    .map((w) => (Object.hasOwn(SHORT, w) ? SHORT[w] : w))
    .join(" ");

/** Any of the phrases: whole words, or a word start when the phrase ends in "*". Gurmukhi matches anywhere. */
export const mentions = (q: string, phrases: readonly string[]) =>
  phrases.some((p) => (/[\u0A00-\u0A7F]/.test(p) ? q.includes(p) : p.endsWith("*") ? ` ${q}`.includes(` ${p.slice(0, -1)}`) : ` ${q} `.includes(` ${p} `)));

/**
 * One typing slip apart: a letter missed or doubled ("surey") in words of five letters or more,
 * a letter wrong or two swapped ("calgery", "abbotsfrod") from six, so "write" is not "White".
 */
export function almost(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const [ra, rb] = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  if (!ra || !rb) return ra.length + rb.length === 1;
  return a.length > 5 && ((ra.length === 1 && rb.length === 1) || (ra.length === 2 && rb === ra[1] + ra[0]));
}

/* What each topic sounds like: English, slang, everyday romanised Punjabi and Hindi, and Gurmukhi. */
export const WORDS = {
  urgent: ["suicide", "suicidal", "kill myself", "want to die", "end my life", "hurt myself", "ambulance", "call 911", "emergency", "ਖ਼ੁਦਕੁਸ਼ੀ", "ਐਮਰਜੈਂਸੀ"],
  hello: ["hi", "hii", "hy", "hello", "helo", "hlo", "helloo", "hey", "heyy", "heya", "hiya", "hai", "yo", "oye", "oi", "howdy", "hola", "bonjour", "salut", "greetings", "wagwan", "gday", "gm", "sup", "whatsup", "wassup", "wasup", "whassup", "wazzup", "what is up", "sat sri akal", "sat shri akal", "sat sri akaal", "ssa", "namaste", "namaskar", "salaam", "salam", "assalam*", "kem cho", "vanakkam", "good morning", "good afternoon", "good evening", "morning", "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "ਹੈਲੋ", "ਹਾਂਜੀ", "ਨਮਸਤੇ"],
  howAreYou: ["how are you", "how is it going", "how you doing", "how are things", "how is your day", "how do you do", "you good", "you ok", "kiddan", "kidda", "kiddaan", "ki haal", "ki hal", "ki haal chaal", "kaise ho", "kya haal", "ਕੀ ਹਾਲ", "ਕਿਵੇਂ ਹੋ", "ਕਿੱਦਾਂ"],
  bye: ["bye", "byee", "goodbye", "good bye", "bye bye", "cya", "see you", "see ya", "ttyl", "good night", "goodnight", "gn", "later", "take care", "have a good day", "have a nice day", "rab rakha", "alvida", "ਅਲਵਿਦਾ", "ਰੱਬ ਰਾਖਾ", "ਫਿਰ ਮਿਲਾਂਗੇ"],
  thanks: ["thanks", "thank you", "thank", "thx", "cheers", "appreciate*", "shukriya", "dhanwad", "dhanvaad", "dhanyavad", "meharbani", "ਧੰਨਵਾਦ", "ਸ਼ੁਕਰੀਆ", "ਮਿਹਰਬਾਨੀ"],
  okay: ["ok", "okay", "okey", "okk", "k", "kk", "cool", "great", "nice", "awesome", "amazing", "perfect", "excellent", "good", "fine", "alright", "sweet", "got it", "sounds good", "makes sense", "understood", "wow", "lol", "haha", "hehe", "lmao", "good bot", "love it", "love you", "theek", "thik", "theek hai", "vadiya", "vadhiya", "changa", "acha", "accha", "ਠੀਕ", "ਵਧੀਆ", "ਚੰਗਾ", "ਅੱਛਾ"],
  yes: ["yes", "yeah", "yep", "yup", "yea", "yess", "sure", "yes please", "of course", "still here", "i am here", "haan", "han", "hanji", "haanji", "ਹਾਂ", "ਹਾਂ ਜੀ"],
  no: ["no", "nope", "nah", "no thanks", "not now", "nothing", "nevermind", "never mind", "no thank you", "nahi", "nahin", "ਨਹੀਂ", "ਨਾ"],
  abuse: ["stupid", "idiot", "useless", "dumb", "you suck", "sucks", "trash", "garbage", "shit*", "fuck*", "wtf", "hate you", "bad bot", "not helpful", "worst", "ਬੇਕਾਰ"],
  bot: ["are you a bot", "bot", "chatbot", "robot", "are you human", "are you a human", "are you real", "are you a real person", "are you a person", "are you ai", "ai", "chatgpt", "gpt", "gemini", "claude", "who are you", "what are you", "your name", "who is this", "tu kaun", "tusi kaun", "ਤੁਸੀਂ ਕੌਣ", "ਰੋਬੋਟ"],
  maker: ["who made this website", "who built this website", "who made this site", "who built this site", "who designed*", "who made you", "who built you", "who created you", "who developed*", "website by", "ethixweb"],
  help: ["help", "help me", "what can you do", "what can i ask", "what do you know", "options", "menu", "how does this work", "madad", "ਮਦਦ"],
  language: ["speak punjabi", "in punjabi", "punjabi language", "speak hindi", "in hindi", "speak english", "in english", "change language", "language", "translate", "punjabi vich", "punjabi ch", "ਪੰਜਾਬੀ ਵਿੱਚ", "ਭਾਸ਼ਾ", "ਅੰਗਰੇਜ਼ੀ"],
  clock: ["what time is it", "current time", "time now", "what day is it", "what day is today", "what is the date", "todays date", "what date", "ਕਿੰਨੇ ਵੱਜੇ", "ਅੱਜ ਕਿਹੜਾ ਦਿਨ"],
  jobs: ["job*", "career*", "hiring", "hire", "employment", "vacanc*", "position*", "resume", "cv", "work for you", "work at fruiticana", "work here", "work with you", "part time", "full time", "apply*", "naukri", "nokri", "kam chahida", "ਨੌਕਰੀ", "ਅਸਾਮੀ"],
  party: ["party", "parties", "bulk", "wholesale", "catering", "cater", "wedding*", "viah", "large order", "big order", "ਪਾਰਟੀ", "ਥੋਕ", "ਵਿਆਹ"],
  feedback: ["complain*", "complaint*", "feedback", "refund*", "return*", "exchange", "rotten", "spoiled", "expired", "stale", "mouldy", "moldy", "rude", "bad experience", "bad service", "overcharged", "wrong price", "ਸ਼ਿਕਾਇਤ", "ਵਾਪਸ"],
  payment: ["payment*", "pay", "credit card*", "debit*", "visa", "mastercard", "amex", "american express", "interac", "cash", "apple pay", "google pay", "tap", "ਭੁਗਤਾਨ", "ਕਾਰਡ"],
  diet: ["halal", "jhatka", "kosher", "vegan", "vegetarian", "gluten*", "allerg*", "ingredient*", "nut free", "dairy free", "sugar free", "nutrition facts", "ਹਲਾਲ", "ਐਲਰਜੀ"],
  askStore: ["parking", "gift card*", "loyalty", "points", "reward*", "membership", "washroom*", "bathroom*", "toilet*", "atm", "price match*", "rain check*", "wheelchair", "lost and found", "lost my", "special request", "pre order", "preorder", "pick up", "pickup", "curbside", "ਪਾਰਕਿੰਗ", "ਗਿਫਟ ਕਾਰਡ"],
  partner: ["sponsor*", "donat*", "charity", "fundrais*", "supplier*", "vendor*", "become a supplier", "partner*", "media", "press", "franchise*", "lease", "real estate", "ਦਾਨ", "ਸਪਾਂਸਰ"],
  newsletter: ["newsletter*", "subscribe", "sign up", "signup", "mailing list", "email me", "notify me", "unsubscribe", "whatsapp", "ਨਿਊਜ਼ਲੈਟਰ"],
  social: ["instagram", "insta", "facebook", "fb", "twitter", "youtube", "tiktok", "social media", "socials", "ਇੰਸਟਾਗ੍ਰਾਮ", "ਫੇਸਬੁੱਕ"],
  access: ["bigger text", "larger text", "text size", "font size", "accessib*", "high contrast", "read aloud", "screen reader", "can not read", "ਵੱਡੇ ਅੱਖਰ"],
  privacy: ["privacy", "my data", "personal information", "are you recording", "do you save", "cookies policy", "ਨਿੱਜਤਾ"],
  mangoes: ["mango*", "amb", "aam", "rajan", "ਅੰਬ"],
  delivery: ["deliver*", "delivery", "instacart", "uber*", "doordash", "skip the dishes", "skipthedishes", "online order*", "order online", "shop online", "buy online", "ship to", "shipping", "ghar mangwa*", "ਡਿਲੀਵਰੀ", "ਆਨਲਾਈਨ ਆਰਡਰ"],
  holidays: ["holiday*", "christmas", "boxing day", "new year*", "easter", "good friday", "canada day", "thanksgiving", "labour day", "labor day", "family day", "victoria day", "remembrance day", "stat", "ਛੁੱਟੀ", "ਕ੍ਰਿਸਮਸ"],
  specials: ["special*", "flyer*", "flier*", "deal", "deals", "sale", "sales", "on sale", "offer*", "discount*", "coupon*", "promo", "promos", "promotion*", "savings", "cheap*", "lowest price*", "price list", "prices", "bargain*", "ad", "sasta", "saste", "sasti", "ਸਪੈਸ਼ਲ", "ਫਲਾਇਰ", "ਸੇਲ", "ਛੋਟ", "ਸਸਤ", "ਕੀਮਤਾਂ"],
  week: ["this week", "whats on", "what is on", "what is new", "what is happening", "going on", "happening", "any news", "news", "latest", "update*", "announcement*", "is hafte", "ਇਸ ਹਫ਼ਤੇ", "ਨਵਾਂ ਕੀ", "ਕੀ ਨਵਾਂ"],
  indican: ["indican", "house brand", "own brand", "store brand"],
  stock: ["price*", "cost*", "how much", "rate", "rates", "stock", "available", "availability", "do you have", "have you got", "do you sell", "do you carry", "you guys have", "got any", "any", "is there", "sell", "buy", "looking for", "need", "kinne da", "kine da", "kinne di", "kinne de", "kitne ka", "kitne ki", "ki rate", "milda", "mildi", "milde", "ਕੀਮਤ", "ਭਾਅ", "ਰੇਟ", "ਕਿੰਨੇ ਦਾ", "ਕਿੰਨੇ ਦੀ", "ਕਿੰਨੇ ਦੇ", "ਮਿਲਦਾ", "ਮਿਲਦੇ", "ਮਿਲਦੀ"],
  events: ["event*", "giveaway*", "contest*", "diwali", "vaisakhi", "ਸਮਾਗਮ", "ਦੀਵਾਲੀ", "ਵਿਸਾਖੀ", "ਮੁਕਾਬਲਾ"],
  about: ["about fruiticana", "about you", "about us", "about the company", "your story", "history", "founded", "who owns", "owner", "ceo", "president", "started", "how old", "since when", "how many stores", "how many locations", "how many branches", "tony singh", "ਇਤਿਹਾਸ", "ਮਾਲਕ", "ਕਿੰਨੇ ਸਟੋਰ", "ਕਦੋਂ ਸ਼ੁਰੂ"],
  person: ["person", "human", "agent", "someone", "somebody", "representative", "rep", "manager", "contact*", "call", "phone", "email*", "number", "head office", "headquarter*", "customer service", "customer support", "talk", "speak", "ਗੱਲ ਕਰ", "ਫ਼ੋਨ", "ਫੋਨ", "ਨੰਬਰ", "ਸੰਪਰਕ", "ਈਮੇਲ", "ਦਫ਼ਤਰ"],
  office: ["head office", "headquarter*", "main office", "corporate office", "ਮੁੱਖ ਦਫ਼ਤਰ"],
  near: ["near*", "closest", "close to me", "close by", "around me", "around here", "location*", "locator", "address*", "directions", "find a store", "store finder", "where are you", "where is your store", "where is the store", "where can i find you", "where", "which area*", "which cities", "nede", "nere", "nerhe", "kithe", "kidhar", "kahan", "ਨੇੜ", "ਕਿੱਥੇ", "ਲੋਕੇਸ਼ਨ", "ਪਤਾ"],
  hours: ["open", "opens", "opening", "close", "closed", "closes", "closing", "hours", "time", "timing*", "today", "tonight", "tomorrow", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "weekend*", "late", "khulla", "khula", "khulda", "khulde", "kinne vaje", "kine vaje", "kitne baje", "band", "ਖੁੱਲ੍ਹ", "ਬੰਦ", "ਸਮਾਂ", "ਵਜੇ"],
} as const satisfies Record<string, string[]>;

export type Topic = keyof typeof WORDS;

/** The parts of a store card someone can ask for by name. */
export const ASKED = {
  phone: ["phone", "number", "call", "contact*", "ਫ਼ੋਨ", "ਫੋਨ", "ਨੰਬਰ"],
  address: ["address*", "where", "directions", "located", "location*", "street", "how do i get", "kithe", "ਪਤਾ", "ਕਿੱਥੇ", "ਰਸਤਾ"],
  hours: WORDS.hours,
} as const;

/** Words that carry no meaning of their own when looking for a product or searching the site. */
export const FILLER = new Set(
  (
    "a an the is are was were be been am i you your we our us they them their it its this that these those there here do does did have has had got get can could will would should may might must to of in on at for from with by about as or and but if so not " +
    "what when where who why how which whats please me my mine some any more most much many one ones ok hi hello hey yo tell show give know want need looking find see let like just also too very really still right now today tonight tomorrow week weekly this fruiticana fruiticanas store stores shop guys price prices priced cost costs rate rates sale sales special specials deal deals flyer cheap cheapest stock available sell selling carry buy buying per each much going say said think thing things stuff something anything everything good best new fresh big " +
    "hai hain ka ki ke da di de nu ton te vich ch hoga aa ae ji bhai paji paaji kinne kine kitne milda mildi milde chahida ਦਾ ਦੀ ਦੇ ਨੂੰ ਹੈ ਹਨ ਕੀ ਤੇ ਅਤੇ ਵਿੱਚ ਤੋਂ ਜੀ ਕਿੰਨੇ ਮਿਲਦਾ ਮਿਲਦੀ ਮਿਲਦੇ ਕੀਮਤ ਭਾਅ ਰੇਟ"
  ).split(" "),
);

/** The words left once filler is out. */
export const content = (q: string) => q.split(" ").filter((w) => w.length > 1 && !FILLER.has(w));

/** A word's stem, enough to put "sells", "seller" and "selling" or "apples" and "apple" together. */
export const stem = (w: string) =>
  /[^a-z]/.test(w) || w.length < 4 ? w : w.replace(/ies$/, "y").replace(/(ch|sh|x|ss|o)es$/, "$1").replace(/([^s])s$/, "$1").replace(/(.{4,})(ing|ed)$/, "$1");

const VOCABULARY = new Set(Object.values(WORDS).flat().flatMap((p) => p.replace("*", "").split(" ")).filter((w) => /^[a-z]{5,}$/.test(w)));

/** Second reading for a question nothing matched: each word found nowhere on the site (`fine`) becomes the topic word one slip away. */
export const respell = (q: string, extra: Iterable<string>, fine: Set<string>) => {
  const known = new Set([...VOCABULARY, ...[...extra].filter((w) => /^[a-z]{5,}$/.test(w))]);
  return q
    .split(" ")
    .map((w) => (known.has(w) || fine.has(w) || FILLER.has(w) || w.length < 5 ? w : ([...known].find((k) => almost(w, k) || almost(stem(w), stem(k))) ?? w)))
    .join(" ");
};
