import { plainText, wordKey, type Cell } from "./cells.ts";
import type { ImportField } from "./fields.ts";

/** A sheet of a spreadsheet, or a whole CSV file. */
export type Table = Cell[][];

/** For each column of the file, the field it fills; null: not used. */
export type Mapping = (ImportField | null)[];

/**
 * Titles seen on agencies' lists, in Arabic, French and English, and those of
 * our own export. `exact`: words too short or too common to be looked for
 * inside a longer title ("Nom du père" is not the customer's name).
 */
const TITLES: Record<ImportField, { exact?: string[]; within?: string[] }> = {
  name: {
    exact: ["client", "pelerin", "اسم العميل", "اسم المعتمر", "المعتمر", "العميل"],
    within: [
      "nom complet",
      "nom et prenom",
      "noms et prenoms",
      "nom prenom",
      "prenom et nom",
      "full name",
      "الاسم الكامل",
      "الاسم واللقب",
      "اللقب والاسم",
      "الاسم و اللقب",
      "اللقب و الاسم",
    ],
  },
  firstName: { exact: ["الاسم", "اسم", "الاسم بالعربية"], within: ["prenom en arabe", "prenom arabe", "الاسم بالعربية"] },
  lastName: { exact: ["اللقب", "لقب"], within: ["nom en arabe", "nom arabe", "اللقب بالعربية"] },
  nameLatin: {
    within: [
      "الاسم الكامل باللاتينية",
      "الاسم الكامل بالفرنسية",
      "الاسم واللقب باللاتينية",
      "الاسم واللقب بالفرنسية",
      "nom complet en latin",
      "nom complet latin",
    ],
  },
  firstNameLatin: {
    exact: ["prenom", "prenoms", "الاسم لاتيني"],
    within: ["prenom en latin", "prenom latin", "first name", "given name", "given names", "الاسم باللاتينية", "الاسم بالفرنسية", "الاسم اللاتيني"],
  },
  lastNameLatin: {
    exact: ["nom", "noms", "اللقب لاتيني"],
    within: [
      "nom en latin",
      "nom latin",
      "nom de famille",
      "last name",
      "surname",
      "family name",
      "اللقب باللاتينية",
      "اللقب بالفرنسية",
      "اللقب اللاتيني",
    ],
  },
  passport: { exact: ["الجواز", "ppt"], within: ["passeport", "passport", "رقم الجواز", "رقم جواز السفر", "جواز السفر"] },
  passportIssue: {
    within: [
      "date de delivrance",
      "delivre le",
      "date d emission",
      "issue date",
      "date of issue",
      "تاريخ الاصدار",
      "تاريخ اصدار الجواز",
      "تاريخ اصدار",
    ],
  },
  passportExpiry: {
    exact: ["validite", "الصلاحية"],
    within: [
      "date d expiration",
      "date expiration",
      "expiration du passeport",
      "expiration",
      "expire le",
      "valable jusqu",
      "expiry date",
      "expiry",
      "تاريخ الانتهاء",
      "تاريخ انتهاء",
      "انتهاء الجواز",
      "انتهاء الصلاحية",
      "صلاحية الجواز",
    ],
  },
  dateOfBirth: {
    exact: ["ddn", "dob", "ne le", "nee le", "ne e le", "naissance", "الميلاد", "الازدياد"],
    within: ["date de naissance", "date naissance", "birth date", "date of birth", "birthdate", "تاريخ الميلاد", "تاريخ الازدياد"],
  },
  placeOfBirth: { within: ["lieu de naissance", "lieu naissance", "place of birth", "birth place", "مكان الميلاد", "مكان الازدياد"] },
  gender: { exact: ["sexe", "sex", "genre", "gender", "الجنس", "جنس"] },
  nationality: { within: ["nationalite", "nationality", "الجنسية"] },
  nin: {
    exact: ["nin", "n i n"],
    within: [
      "identite nationale",
      "identification nationale",
      "identification national",
      "numero national",
      "رقم التعريف الوطني",
      "التعريف الوطني",
      "الرقم الوطني",
    ],
  },
  phone: {
    exact: ["tel", "n tel", "gsm", "phone", "tel 1", "هاتف", "الهاتف", "الجوال", "النقال"],
    within: ["telephone", "mobile", "portable", "رقم الهاتف"],
  },
  whatsapp: { exact: ["tel 2", "telephone 2"], within: ["whatsapp", "autre numero", "واتساب", "واتس اب"] },
  email: { exact: ["mail"], within: ["e mail", "email", "courriel", "البريد الالكتروني", "الايميل"] },
  address: { within: ["adresse", "address", "العنوان"] },
  wilaya: { exact: ["ville", "city", "المدينة"], within: ["wilaya", "الولاية"] },
  bloodType: { exact: ["groupage"], within: ["groupe sanguin", "blood", "فصيلة الدم", "زمرة الدم", "الزمرة الدموية"] },
  healthIssues: { within: ["maladie", "remarques medicales", "etat de sante", "الحالة الصحية", "الامراض", "ملاحظات طبية", "ملاحظات صحية"] },
  notes: { exact: ["note", "notes", "ملاحظات", "ملاحظة"], within: ["remarque", "observation", "ملاحظات عامة"] },
};

const KNOWN = Object.entries(TITLES).flatMap(([field, { exact = [], within = [] }]) => [
  ...exact.map((title) => ({ field: field as ImportField, title: wordKey(title), whole: true })),
  ...within.map((title) => ({ field: field as ImportField, title: wordKey(title), whole: false })),
]);

/** How well a title names a field: the longest words found win ("Date d'expiration du passeport" is a date). */
function scores(header: string) {
  const key = wordKey(header);
  if (!key) return [];
  return KNOWN.flatMap(({ field, title, whole }) => {
    if (key === title) return [{ field, score: 1000 + title.length }];
    // Long words may have an ending ("passeports"); short ones must stand alone.
    const found = !whole && ` ${key} `.includes(title.length > 6 ? ` ${title}` : ` ${title} `);
    return found ? [{ field, score: title.length }] : [];
  });
}

/** The field of each column, from its title. A field is given to one column only: the best match. */
export function guessMapping(titles: Cell[]): Mapping {
  const mapping: Mapping = Array.from(titles, () => null);
  const wishes = Array.from(titles, (title, column) => scores(plainText(String(title ?? ""))).map((wish) => ({ ...wish, column })))
    .flat()
    .sort((a, b) => b.score - a.score || a.column - b.column);
  for (const { field, column } of wishes) {
    if (mapping[column] === null && !mapping.includes(field)) mapping[column] = field;
  }
  // "Nom" or "الاسم" alone, without a column for the rest of the name: it holds the whole name.
  const has = (...fields: ImportField[]) => fields.some((field) => mapping.includes(field));
  if (!has("name")) {
    if (has("lastNameLatin") && !has("firstNameLatin", "firstName"))
      mapping[mapping.indexOf("lastNameLatin")] = has("lastName") ? "lastNameLatin" : "name";
    else if (has("firstName") && !has("lastName", "lastNameLatin")) mapping[mapping.indexOf("firstName")] = "name";
  }
  return mapping;
}

/** Lines looked at for the titles: lists often start with the agency's name and the trip. */
const TITLE_LINES = 15;

/** The line of the titles (0-based), or -1 when no line looks like titles. */
export function findTitles(table: Table): number {
  let best = -1;
  let most = 1; // one known word alone may be a coincidence
  table.slice(0, TITLE_LINES).forEach((row, index) => {
    const found = guessMapping(row).filter(Boolean).length;
    if (found > most) [best, most] = [index, found];
  });
  return best;
}
