// Amounts in words (phase 1, piece 5). Run with `npm test` (Node's own test
// runner; the .ts module is loaded with --experimental-strip-types).
import { test } from "node:test";
import assert from "node:assert/strict";
import { amountInWords } from "./amount-words.ts";

/** [amount, expected words] */
const check = (language, cases) => {
  for (const [amount, words] of cases) assert.equal(amountInWords(amount, language), words, `${language} ${amount}`);
};

test("Arabic: the currency agrees with the number", () => {
  check("ar", [
    [0, "صفر دينار جزائري"],
    [1, "دينار جزائري واحد"],
    [2, "ديناران جزائريان"],
    [3, "ثلاثة دنانير جزائرية"],
    [10, "عشرة دنانير جزائرية"],
    [11, "أحد عشر دينارًا جزائريًا"],
    [12, "اثنا عشر دينارًا جزائريًا"],
    [21, "واحد وعشرون دينارًا جزائريًا"],
    [45, "خمسة وأربعون دينارًا جزائريًا"],
    [100, "مائة دينار جزائري"],
    [103, "مائة وثلاثة دنانير جزائرية"],
    [150, "مائة وخمسون دينارًا جزائريًا"],
    [200, "مائتا دينار جزائري"],
    [250, "مائتان وخمسون دينارًا جزائريًا"],
  ]);
});

test("Arabic: thousands, millions and billions", () => {
  check("ar", [
    [1000, "ألف دينار جزائري"],
    [1001, "ألف وواحد دينار جزائري"],
    [1500, "ألف وخمسمائة دينار جزائري"],
    [2000, "ألفا دينار جزائري"],
    [2500, "ألفان وخمسمائة دينار جزائري"],
    [3000, "ثلاثة آلاف دينار جزائري"],
    [10000, "عشرة آلاف دينار جزائري"],
    [11000, "أحد عشر ألف دينار جزائري"],
    [25500, "خمسة وعشرون ألفًا وخمسمائة دينار جزائري"],
    [60000, "ستون ألف دينار جزائري"],
    [100000, "مائة ألف دينار جزائري"],
    [103000, "مائة وثلاثة آلاف دينار جزائري"],
    [200000, "مائتا ألف دينار جزائري"],
    [200500, "مائتا ألف وخمسمائة دينار جزائري"],
    [250000, "مائتان وخمسون ألف دينار جزائري"],
    [1000000, "مليون دينار جزائري"],
    [1500000, "مليون وخمسمائة ألف دينار جزائري"],
    [2000000, "مليونا دينار جزائري"],
    [3250000, "ثلاثة ملايين ومائتان وخمسون ألف دينار جزائري"],
    [12000000, "اثنا عشر مليون دينار جزائري"],
    [1000000000, "مليار دينار جزائري"],
    [999999999999, "تسعمائة وتسعة وتسعون مليارًا وتسعمائة وتسعة وتسعون مليونًا وتسعمائة وتسعة وتسعون ألفًا وتسعمائة وتسعة وتسعون دينارًا جزائريًا"],
  ]);
});

test("Arabic: centimes", () => {
  check("ar", [
    [0.01, "سنتيم واحد"],
    [0.02, "سنتيمان"],
    [0.05, "خمسة سنتيمات"],
    [0.5, "خمسون سنتيمًا"],
    [1500.5, "ألف وخمسمائة دينار جزائري وخمسون سنتيمًا"],
    [25500.29, "خمسة وعشرون ألفًا وخمسمائة دينار جزائري وتسعة وعشرون سنتيمًا"],
  ]);
});

test("French: traditional spelling", () => {
  check("fr", [
    [0, "zéro dinar algérien"],
    [1, "un dinar algérien"],
    [17, "dix-sept dinars algériens"],
    [21, "vingt et un dinars algériens"],
    [70, "soixante-dix dinars algériens"],
    [71, "soixante et onze dinars algériens"],
    [80, "quatre-vingts dinars algériens"],
    [81, "quatre-vingt-un dinars algériens"],
    [99, "quatre-vingt-dix-neuf dinars algériens"],
    [100, "cent dinars algériens"],
    [200, "deux cents dinars algériens"],
    [201, "deux cent un dinars algériens"],
    [1000, "mille dinars algériens"],
    [25500, "vingt-cinq mille cinq cents dinars algériens"],
    [80000, "quatre-vingt mille dinars algériens"],
    [200000, "deux cent mille dinars algériens"],
    [1000000, "un million de dinars algériens"],
    [2500000, "deux millions cinq cent mille dinars algériens"],
    [200000000, "deux cents millions de dinars algériens"],
    [1000000000, "un milliard de dinars algériens"],
  ]);
});

test("French: centimes", () => {
  check("fr", [
    [0.01, "un centime"],
    [0.5, "cinquante centimes"],
    [1500.5, "mille cinq cents dinars algériens et cinquante centimes"],
    [0.29, "vingt-neuf centimes"],
  ]);
});

test("not an amount", () => {
  for (const amount of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e12]) assert.equal(amountInWords(amount, "ar"), null);
});
