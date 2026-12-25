/**
 * Amounts in words on printed documents (phase 1, piece 5): receipts,
 * vouchers and contracts state the sum in letters as well as in figures, in
 * the language the document is printed in.
 *
 * Written here rather than taken from a library because the Arabic must agree
 * with what is counted (ديناران، ثلاثة دنانير، أحد عشر دينارًا، مائتا ألف
 * دينار...) the way Algerian documents write it, and both languages need the
 * centimes. Kept free of imports so `npm test` can run it with Node alone
 * (amount-words.test.mjs).
 */

export type WordsLanguage = "ar" | "fr";

/** The largest amount the API accepts (MAX_AMOUNT on the server). */
const MAX_AMOUNT = 999_999_999_999.99;

/** "25500.5" → "vingt-cinq mille cinq cents dinars algériens et cinquante centimes"; null for what is not an amount. */
export function amountInWords(amount: number, language: WordsLanguage): string | null {
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) return null;
  // In centimes first, so 0.29 is 29 centimes and not 28.999...
  const total = Math.round(amount * 100);
  const dinars = Math.floor(total / 100);
  const centimes = total % 100;
  return language === "ar" ? arabic(dinars, centimes) : french(dinars, centimes);
}

/** Splits 0–999 999 999 999 into billions, millions, thousands and the rest, each 0–999. */
const groupsOf = (n: number) => [Math.floor(n / 1e9), Math.floor(n / 1e6) % 1000, Math.floor(n / 1000) % 1000, n % 1000] as const;

// --- Arabic -------------------------------------------------------------------
// Everything counted here is masculine (دينار، سنتيم، ألف، مليون، مليار), so 3–10
// take the feminine form (ثلاثة) and 11–99 take the singular in the accusative.

const AR_UNITS = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة"];
const AR_TEENS = ["أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const AR_TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const AR_HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];

/** 1–99. */
function arBelow100(n: number): string {
  if (n <= 10) return AR_UNITS[n];
  if (n < 20) return AR_TEENS[n - 11];
  const unit = n % 10;
  const tens = AR_TENS[Math.floor(n / 10)];
  return unit === 0 ? tens : `${AR_UNITS[unit]} و${tens}`;
}

/** 1–999. */
function arBelow1000(n: number): string {
  const rest = n % 100;
  return [AR_HUNDREDS[Math.floor(n / 100)], rest ? arBelow100(rest) : ""].filter(Boolean).join(" و");
}

/** The forms of a counted word. */
interface ArNoun {
  /** 1: "ألف" (a scale is never "واحد ألف"); a currency adds "واحد" after it. */
  one: string;
  /** 2, and 2 directly before what it counts ("ألفا دينار"). */
  two: string;
  twoBefore: string;
  /** 3–10: "ثلاثة آلاف". */
  few: string;
  /** 11–99: "أحد عشر ألفًا". */
  many: string;
  /** After a round hundred, and 11–99 directly before what it counts: "مائة ألف"، "أحد عشر ألف دينار". */
  single: string;
}

const THOUSAND: ArNoun = { one: "ألف", two: "ألفان", twoBefore: "ألفا", few: "آلاف", many: "ألفًا", single: "ألف" };
const MILLION: ArNoun = { one: "مليون", two: "مليونان", twoBefore: "مليونا", few: "ملايين", many: "مليونًا", single: "مليون" };
const BILLION: ArNoun = { one: "مليار", two: "ملياران", twoBefore: "مليارا", few: "مليارات", many: "مليارًا", single: "مليار" };
const DINAR: ArNoun = {
  one: "دينار جزائري واحد",
  two: "ديناران جزائريان",
  twoBefore: "ديناران جزائريان",
  few: "دنانير جزائرية",
  many: "دينارًا جزائريًا",
  single: "دينار جزائري",
};
const CENTIME: ArNoun = { one: "سنتيم واحد", two: "سنتيمان", twoBefore: "سنتيمان", few: "سنتيمات", many: "سنتيمًا", single: "سنتيم" };

/**
 * `n` (1–999) of `noun`. `before`: the words that follow are what this group
 * counts (the currency), so it takes the construct form: "مائتا ألف دينار".
 */
function arCount(n: number, noun: ArNoun, before = false): string {
  if (n === 1) return noun.one;
  if (n === 2) return before ? noun.twoBefore : noun.two;
  const rest = n % 100;
  // A round 200 directly before the counted word loses its ن: "مائتا ألف".
  const words = n === 200 ? "مائتا" : arBelow1000(n);
  if (rest >= 3 && rest <= 10) return `${words} ${noun.few}`;
  if (rest >= 11 && !before) return `${words} ${noun.many}`;
  return `${words} ${noun.single}`;
}

/** The currency's form after a whole number of dinars: ثلاثة دنانير، أحد عشر دينارًا، مائة دينار. */
function dinarAfter(n: number): string {
  if (n === 1) return DINAR.one;
  if (n === 2) return DINAR.two;
  const rest = n % 100;
  if (rest >= 3 && rest <= 10) return DINAR.few;
  if (rest >= 11) return DINAR.many;
  return DINAR.single;
}

function arabic(dinars: number, centimes: number): string {
  const parts: string[] = [];
  if (dinars > 0) {
    const [billions, millions, thousands, rest] = groupsOf(dinars);
    const scales: Array<[number, ArNoun]> = [
      [billions, BILLION],
      [millions, MILLION],
      [thousands, THOUSAND],
    ];
    const last = scales.findLastIndex(([count]) => count > 0);
    const words = scales.flatMap(([count, noun], i) => (count > 0 ? [arCount(count, noun, rest === 0 && i === last)] : []));
    // The last group is counted by the currency, which follows it: "مائتا دينار".
    if (rest > 0) words.push(rest === 200 ? "مائتا" : arBelow1000(rest));
    // One and two are said by the currency alone: "دينار جزائري واحد", "ديناران جزائريان".
    parts.push(dinars <= 2 ? dinarAfter(dinars) : `${words.join(" و")} ${dinarAfter(dinars)}`);
  }
  if (centimes > 0) parts.push(arCount(centimes, CENTIME));
  return parts.length > 0 ? parts.join(" و") : `صفر ${DINAR.single}`;
}

// --- French ---------------------------------------------------------------------
// Traditional spelling, as on Algerian documents: "vingt et un", "quatre-vingts",
// "deux cents" but "deux cent mille", "un million de dinars".

const FR_UNITS = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
];
const FR_TENS = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0–99. */
function frBelow100(n: number): string {
  if (n <= 16) return FR_UNITS[n];
  if (n < 20) return `dix-${FR_UNITS[n - 10]}`;
  if (n < 70) {
    const unit = n % 10;
    const tens = FR_TENS[Math.floor(n / 10)];
    return unit === 0 ? tens : unit === 1 ? `${tens} et un` : `${tens}-${FR_UNITS[unit]}`;
  }
  if (n < 80) return n === 71 ? "soixante et onze" : `soixante-${frBelow100(n - 60)}`;
  return n === 80 ? "quatre-vingts" : `quatre-vingt-${frBelow100(n - 80)}`;
}

/** 1–999. `beforeMille`: "cents" and "quatre-vingts" lose their s before "mille" (an adjective). */
function frBelow1000(n: number, beforeMille = false): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const head = hundreds === 0 ? "" : hundreds === 1 ? "cent" : `${FR_UNITS[hundreds]} cents`;
  const words = rest === 0 ? head : [head.replace(/s$/, ""), frBelow100(rest)].filter(Boolean).join(" ");
  return beforeMille ? words.replace(/(cent|vingt)s$/, "$1") : words;
}

/** 0–999 999 999 999. */
function frNumber(n: number): string {
  if (n === 0) return FR_UNITS[0];
  const [billions, millions, thousands, rest] = groupsOf(n);
  return [
    billions > 0 && `${frBelow1000(billions)} ${billions > 1 ? "milliards" : "milliard"}`,
    millions > 0 && `${frBelow1000(millions)} ${millions > 1 ? "millions" : "million"}`,
    thousands > 0 && (thousands === 1 ? "mille" : `${frBelow1000(thousands, true)} mille`),
    rest > 0 && frBelow1000(rest),
  ]
    .filter(Boolean)
    .join(" ");
}

function french(dinars: number, centimes: number): string {
  // "un million de dinars": a round million or milliard is a noun, followed by "de".
  const of = dinars >= 1e6 && dinars % 1e6 === 0 ? "de " : "";
  const money = `${frNumber(dinars)} ${of}${dinars > 1 ? "dinars algériens" : "dinar algérien"}`;
  if (centimes === 0) return money;
  const cents = `${frNumber(centimes)} ${centimes > 1 ? "centimes" : "centime"}`;
  return dinars === 0 ? cents : `${money} et ${cents}`;
}
