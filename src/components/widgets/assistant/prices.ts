import type { AssistantData, Special } from "@/lib/content/types";
import { almost, content, normalize, stem } from "./language";

/*
 * Prices, read from the product list the team types beside each week's flyer in the Studio.
 */

/** Everyday names for the same thing, each written as one word of the first name. */
const SAME = new Map<string, string>(
  (
    "okra: bhindi bhindia bhendi ladyfinger ladyfingers ਭਿੰਡੀ|onion: pyaz pyaaz piaz ganda gande gandhe ਪਿਆਜ਼ ਗੰਢੇ ਗੰਢਾ|potato: aloo alu aaloo ਆਲੂ|carrot: gajar gajjar gajran ਗਾਜਰ ਗਾਜਰਾਂ|" +
    "eggplant: baingan baigan bengan brinjal aubergine ਬੈਂਗਣ ਵਤਾਊਂ|ginger: adrak adhrak ਅਦਰਕ|cilantro: dhania dhaniya coriander ਧਨੀਆ|chili: chilli chillies chilies chile mirch mirchi mirchan ਮਿਰਚ ਮਿਰਚਾਂ|saag: rapini rappini ਸਾਗ|spinach: palak ਪਾਲਕ|" +
    "grape: angoor angur ਅੰਗੂਰ|karela: karele karella bittermelon bittergourd ਕਰੇਲਾ ਕਰੇਲੇ|butter: makhan makkhan ਮੱਖਣ|rice: chawal chaul chol ਚੌਲ|basmati: ਬਾਸਮਤੀ|sugar: cheeni chini khand shakkar ਚੀਨੀ ਖੰਡ|tea: chai chah cha chaa ਚਾਹ|biscuit: cookie bisket ਬਿਸਕੁਟ|" +
    "atta: flour aata ata ਆਟਾ|besan: vesan gramflour ਵੇਸਣ|masoor: masar masur masran ਮਸਰ ਮਸਰਾਂ|dal: daal dall dhal lentil ਦਾਲ|pickle: achar achaar aachar ਅਚਾਰ|oil: tel ਤੇਲ|mustard: sarson sarso saron ਸਰ੍ਹੋਂ|zucchini: tori torian toria courgette zuchini zucchinis ਤੋਰੀ ਤੋਰੀਆਂ|" +
    "apple: seb saib ਸੇਬ|moli: mooli muli radish daikon ਮੂਲੀ|diva: diya divas diyas deeva deeve deevay ਦੀਵੇ ਦੀਵਾ|broccoli: brocoli brocolli ਬਰੌਕਲੀ|cauliflower: gobi gobhi ਗੋਭੀ|tomato: tamatar ਟਮਾਟਰ|garlic: lasan lehsun ਲਸਣ|milk: dudh doodh ਦੁੱਧ|yogurt: dahi dhai yoghurt ਦਹੀਂ|banana: kela kele ਕੇਲੇ|" +
    "lemon: nimbu nimboo ਨਿੰਬੂ|cucumber: kheera khira ਖੀਰਾ|chickpea: chole chana channa ਛੋਲੇ|cabbage: bandgobi|pea: matar ਮਟਰ|turmeric: haldi ਹਲਦੀ|cumin: jeera ਜੀਰਾ|ghee: gheo ਘਿਓ|orange: santra ਸੰਤਰਾ|pomegranate: anar ਅਨਾਰ|guava: amrood ਅਮਰੂਦ|paneer: panir ਪਨੀਰ|roti: naan chapati paratha parantha ਰੋਟੀ ਨਾਨ|egg: anda ande ਆਂਡੇ|bread: ਡਬਲਰੋਟੀ|juice: ਜੂਸ|sugarcane: ganna ganne ਗੰਨਾ|coconut: nariyal ਨਾਰੀਅਲ|peanut: moongfali mungfali ਮੂੰਗਫਲੀ|almond: badam ਬਦਾਮ|cashew: kaju ਕਾਜੂ|raisin: kishmish ਸੌਗੀ|jaggery: gur gurh ਗੁੜ|salt: namak loon ਲੂਣ|methi: fenugreek ਮੇਥੀ|lauki: ghiya dudhi ਘੀਆ|papaya: papita ਪਪੀਤਾ|mithai: sweets ਮਿਠਾਈ|samosa: samose ਸਮੋਸਾ"
  )
    .split("|")
    .flatMap((group) => {
      const [name, others] = group.split(": ");
      return others.split(" ").map((o) => [o, name] as const);
    }),
);

/** Two-word names, joined before the lookup. */
const PAIRS: [RegExp, string][] = [
  [/\b(lady) (fingers?)\b/g, "okra"],
  [/\bbitter (melon|gourd)s?\b/g, "karela"],
  [/\b(gram|chickpea) flour\b/g, "besan"],
  [/\b(mustard|sarson da) greens?\b/g, "saag"],
  [/\bsarson da saag\b/g, "saag"],
  [/\bsarson da tel\b/g, "mustard oil"],
  [/\bband gob(h)?i\b/g, "cabbage"],
];

/** Groups people shop by. */
const GROUPS: Record<string, string[]> = {
  vegetable: ["okra", "onion", "potato", "carrot", "eggplant", "ginger", "cilantro", "chili", "saag", "spinach", "karela", "zucchini", "moli", "broccoli", "cauliflower", "tomato", "garlic", "cucumber", "cabbage", "pea", "ਸਬਜ਼ੀ"],
  fruit: ["grape", "apple", "banana", "orange", "pomegranate", "guava", "mango", "melon", "berry", "pear", "papaya"],
  grocery: ["butter", "rice", "sugar", "tea", "biscuit", "atta", "besan", "dal", "pickle", "oil", "chickpea", "ghee", "milk", "yogurt", "turmeric", "cumin"],
};
const GROUP_WORDS = new Map([["vegetable", "vegetable"], ["veggy", "vegetable"], ["ਸਬਜ਼ੀ", "vegetable"], ["ਸਬਜ਼ੀਆਂ", "vegetable"], ["fruit", "fruit"], ["ਫਲ", "fruit"], ["ਫਲਾਂ", "fruit"], ["grocery", "grocery"], ["pantry", "grocery"]]);

/** Describes a product without naming one: "red" alone is not a question about onions. */
const LOOSE = new Set("indian desi style small large big med medium jumbo red green yellow bc reg regular fine split crown long hot seedless mix mixed whipped indican bag bunch lb kg pkg pound gram box case organic punjabi cane".split(" "));

const same = (w: string) => {
  const s = stem(w);
  return SAME.get(w) ?? SAME.get(s) ?? s;
};
const words = (text: string) => {
  let q = normalize(text);
  for (const [re, to] of PAIRS) q = q.replace(re, to);
  return content(q).filter((w) => !/^\d+$/.test(w)).map(same);
};

/** Every product word the assistant knows, for spelling correction. */
export const productWords = (data: AssistantData) => new Set([...SAME.keys(), ...SAME.values(), ...data.flyers.flatMap((f) => f.specials.flatMap((s) => normalize(s.name).split(" ")))]);

const PRODUCTS = new Set(SAME.values());
/** What the question calls for by name ("paneer", "red onions"), whether or not it is on the flyer. */
export const isProductWord = (q: string) => words(q).some((w) => PRODUCTS.has(w));

/** The specials that fit a question, best matches only, plus the product words nothing fitted. */
export function findSpecials(question: string, specials: Special[]) {
  const asked = [...new Set(words(question))];
  const nouns = asked.filter((w) => !LOOSE.has(w));
  if (!nouns.length) return { items: [], group: undefined };
  const scored = specials.map((special) => {
    const has = words(`${special.name} ${special.pa ?? ""}`);
    const hit = (w: string) => has.some((h) => h === w || (!LOOSE.has(h) && almost(w, h)));
    const hits = nouns.filter(hit);
    return { special, hits, score: hits.length ? hits.length * 3 + asked.filter((w) => LOOSE.has(w) && hit(w)).length : 0 };
  });
  // "onions and rice" wants the best of each word, "mustard oil" only what is both
  const picked = new Set<Special>();
  for (const noun of nouns) {
    const with_ = scored.filter((s) => s.hits.includes(noun));
    const top = Math.max(0, ...with_.map((s) => s.score));
    for (const s of with_) if (s.score === top) picked.add(s.special);
  }
  if (picked.size) return { items: specials.filter((s) => picked.has(s)), group: undefined };
  const group = nouns.map((w) => GROUP_WORDS.get(w)).find(Boolean);
  if (!group) return { items: [], group: undefined };
  // mango pickle is not fruit
  const prepared = (list: string[]) => group !== "grocery" && list.some((w) => ["pickle", "juice", "oil"].includes(w));
  return { items: specials.filter((s) => { const has = words(s.name); return !prepared(has) && has.some((w) => GROUPS[group].includes(w)); }), group };
}

/** What you would pay at the till, in dollars: "$2.49 / lb" 2.49, "9 for 98¢" 0.98. */
export function amount(price: string) {
  const dollars = price.match(/\$\s*(\d+(?:\.\d+)?)/);
  if (dollars) return Number(dollars[1]);
  const cents = price.match(/(\d+)\s*¢/);
  return cents ? Number(cents[1]) / 100 : Infinity;
}
