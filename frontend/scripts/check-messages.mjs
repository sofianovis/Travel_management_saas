// Checks the French texts against the Arabic ones (npm run check:messages).
// TypeScript already refuses missing or extra keys; this finds what it cannot:
// a forgotten {value}, a missing plural form, Arabic left in French, and
// French typing rules.
import { readdirSync } from "node:fs";
import { IntlMessageFormat } from "intl-messageformat";

const DIR = new URL("../src/messages/", import.meta.url);
const problems = [];

/** Names of the {values} and <tags> in a text, and the plural forms it handles. */
function parse(text, locale) {
  const names = new Set();
  const visit = (parts) => {
    for (const part of parts) {
      if (part.type !== 0 && part.type !== 7) names.add(part.value); // 0: plain text, 7: "#"
      if (part.type === 6) {
        const needed = new Intl.PluralRules(locale, { type: part.pluralType }).resolvedOptions().pluralCategories;
        // French "many" (1 000 000 de ...) never occurs here: "other" covers it.
        const missing = needed.filter((form) => form !== "many" || locale.startsWith("ar")).filter((form) => !part.options[form]);
        if (missing.length) throw new Error(`no plural form for ${missing.join(", ")}`);
      }
      if (part.options) Object.values(part.options).forEach((option) => visit(option.value));
      if (part.children) visit(part.children);
    }
  };
  visit(new IntlMessageFormat(text, locale).getAst());
  return [...names].sort().join(", ");
}

function compare(ar, fr, path) {
  for (const key of Object.keys(ar)) {
    const at = `${path}.${key}`;
    if (typeof ar[key] === "object") {
      compare(ar[key], fr[key] ?? {}, at);
      continue;
    }
    const text = fr[key];
    if (!text) {
      problems.push(`${at}: no French text`);
      continue;
    }
    try {
      const [inArabic, inFrench] = [parse(ar[key], "ar-DZ"), parse(text, "fr-DZ")];
      if (inArabic !== inFrench) problems.push(`${at}: uses {${inFrench}} instead of {${inArabic}}`);
    } catch (error) {
      problems.push(`${at}: ${error.message}`);
    }
    if (/[؀-ۿ]/.test(text)) problems.push(`${at}: Arabic in the French text`);
    if (text.includes("'")) problems.push(`${at}: use ’ instead of ' (which is special in these texts)`);
    if (/ [:;?!»%]|« /.test(text)) problems.push(`${at}: needs a non-breaking space (U+00A0) beside : ; ? ! % « »`);
  }
}

for (const file of readdirSync(new URL("ar/", DIR)).filter((name) => name !== "index.ts")) {
  const [ar, fr] = await Promise.all(["ar", "fr"].map(async (language) => (await import(new URL(`${language}/${file}`, DIR).href)).default));
  compare(ar, fr, file.replace(".ts", ""));
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("French texts match the Arabic ones.");
