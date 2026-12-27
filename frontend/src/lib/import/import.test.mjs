// Reading a list of customers and a ZIP of passport photos (phase 2, piece 1, step C).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
import { readCell } from "./cells.ts";
import { findTitles, guessMapping } from "./columns.ts";
import { decodeText, parseCsv } from "./csv-table.ts";
import { hasName, inRequests, isComplete, readLines, repeatedLines, toImportRow, withoutBadValues, withValue } from "./lines.ts";
import { openList, openPhotos } from "./open-files.ts";
import { nextToDo, openQuestions, questionOf, review } from "./review.ts";

const TODAY = "2026-12-22";
const read = (field, cell) => readCell(field, cell, TODAY);
const day = (iso) => new Date(`${iso}T00:00:00Z`);

test("dates: the ways agencies write them", () => {
  for (const cell of [day("1980-01-21"), "21/01/1980", "21-1-1980", "21.01.80", "1980-01-21", "21 janvier 1980", "21 جانفي 1980", "٢١/٠١/١٩٨٠", "21/01/1980 00:00", 29241]) {
    assert.deepEqual(read("dateOfBirth", cell), { value: "1980-01-21" }, String(cell));
  }
  assert.equal(read("dateOfBirth", "1er août 1975").value, "1975-08-01");
  // Two digits: a passport is of this century, a birth is in the past.
  assert.equal(read("passportExpiry", "05/03/31").value, "2031-03-05");
  assert.equal(read("dateOfBirth", "05/03/31").value, "1931-03-05");
  // The day counts too: born today, or a hundred tomorrow.
  assert.equal(read("dateOfBirth", "22/12/26").value, "2026-12-22");
  assert.equal(read("dateOfBirth", "23/12/26").value, "1926-12-23");
});

test("dates: what is not certain is never guessed", () => {
  const problem = (field, cell) => read(field, cell).problem?.kind;
  assert.equal(problem("dateOfBirth", "1950"), "yearOnly");
  assert.equal(problem("dateOfBirth", 1950), "yearOnly");
  assert.equal(problem("dateOfBirth", "31/02/1980"), "date");
  assert.equal(problem("dateOfBirth", "01/21/1980"), "date"); // month first
  assert.equal(problem("dateOfBirth", "inconnue"), "date");
  assert.equal(problem("dateOfBirth", day("2028-01-21")), "dateRange"); // "21/01/28" seen by Excel
  assert.equal(problem("passportExpiry", day("1930-01-21")), "dateRange");
  assert.deepEqual(read("dateOfBirth", "1950"), { value: "", problem: { kind: "yearOnly", raw: "1950" } });
  assert.deepEqual(read("dateOfBirth", ""), { value: "" });
  // What staff are shown is written day first, like every date of the platform.
  assert.equal(read("dateOfBirth", day("2028-01-21")).problem.raw, "21/01/2028");
  assert.equal(read("name", day("2026-12-05")).value, "05/12/2026");
  assert.equal(withValue({ values: {}, problems: {} }, "dateOfBirth", "1890-01-21").problems.dateOfBirth.raw, "21/01/1890");
});

test("numbers that Excel damaged are never saved in silence", () => {
  assert.equal(read("nin", "1099 8877 6655 4433 22").value, "109988776655443322");
  assert.equal(read("nin", 109988776655443321).problem.kind, "digitsLost");
  assert.equal(read("nin", 109988776655443321).value, "");
  assert.equal(read("nin", "1,09989E+17").problem.kind, "digitsLost");
  assert.deepEqual(read("passport", 123456789), { value: "123456789" });
  assert.deepEqual(read("passport", 12345678), { value: "12345678", problem: { kind: "zerosLost", raw: "12345678" } });
  assert.equal(read("passport", "ab 12-34 ٥٦").value, "AB123456");
  assert.equal(read("passport", "en cours").problem.kind, "document");
  assert.deepEqual(read("passport", "-"), { value: "" });
  assert.equal(read("passport", "N°77").problem.kind, "document");
});

test("phones: the lost zero, the country code, two numbers in one cell", () => {
  assert.equal(read("phone", 550112233).value, "0550112233");
  assert.equal(read("phone", 21601122).value, "021601122");
  assert.equal(read("phone", 213550112233).value, "+213550112233");
  assert.deepEqual(read("phone", "0550 11 22 33 / 0661 00 00 00"), { value: "0550 11 22 33", second: "0661 00 00 00" });
  assert.equal(read("phone", "néant").problem.kind, "phone");
});

test("sex, nationality and blood group", () => {
  for (const word of ["M", "Homme", "ذكر", "H"]) assert.equal(read("gender", word).value, "male", word);
  for (const word of ["F", "féminin", "أنثى", "Mme"]) assert.equal(read("gender", word).value, "female", word);
  assert.equal(read("gender", "?").problem.kind, "gender");
  for (const word of ["DZ", "Algérienne", "جزائرية", "الجزائر"]) assert.equal(read("nationality", word).value, "DZA", word);
  assert.equal(read("nationality", "Tunisienne").value, "Tunisienne");
  assert.equal(read("bloodType", "o +").value, "O+");
  assert.equal(read("bloodType", "X").problem.kind, "bloodType");
});

test("titles: French, Arabic and our own export", () => {
  assert.deepEqual(guessMapping(["N°", "Nom", "Prénom", "N° Passeport", "Date d'expiration du passeport", "Date de naissance", "Lieu de naissance", "Tél"]), [
    null, "lastNameLatin", "firstNameLatin", "passport", "passportExpiry", "dateOfBirth", "placeOfBirth", "phone",
  ]);
  assert.deepEqual(guessMapping(["الرقم", "اللقب", "الاسم", "رقم جواز السفر", "تاريخ الإصدار", "تاريخ الانتهاء", "تاريخ الميلاد", "الهاتف"]), [
    null, "lastName", "firstName", "passport", "passportIssue", "passportExpiry", "dateOfBirth", "phone",
  ]);
  const french = ["Prénom en arabe", "Nom en arabe", "Prénom en latin", "Nom en latin", "Type", "N° de passeport", "Expiration du passeport", "Identité nationale NIN", "Téléphone", "E-mail", "Naissance", "Nationalité", "Groupe sanguin", "Remarques médicales"];
  assert.deepEqual(guessMapping(french), [
    "firstName", "lastName", "firstNameLatin", "lastNameLatin", null, "passport", "passportExpiry", "nin", "phone", "email", "dateOfBirth", "nationality", "bloodType", "healthIssues",
  ]);
  const family = ["Prénom du père en arabe", "Prénom du père en latin", "Prénom du grand-père en arabe", "Prénom du grand-père en latin", "Profession", "Commune", "Vaccin méningite"];
  assert.deepEqual(guessMapping(family), ["fatherName", "fatherNameLatin", "grandfatherName", "grandfatherNameLatin", "profession", "commune", "meningitisDate"]);
  assert.deepEqual(guessMapping(["اسم الأب", "اسم الأب باللاتينية", "اسم الجد", "اسم الجد باللاتينية", "المهنة", "البلدية", "لقاح السحايا"]), [
    "fatherName", "fatherNameLatin", "grandfatherName", "grandfatherNameLatin", "profession", "commune", "meningitisDate",
  ]);
  assert.deepEqual(guessMapping(["Tél", "Téléphone d'urgence", "Commune de naissance"]), ["phone", "contactPhone", "placeOfBirth"]);
  // One column for the whole name; the mother's name is not asked for.
  assert.deepEqual(guessMapping(["Nom", "Passeport"]), ["name", "passport"]);
  assert.deepEqual(guessMapping(["الاسم", "رقم الجواز"]), ["name", "passport"]);
  assert.deepEqual(guessMapping(["Nom complet", "Nom du père", "Prénom de la mère"]), ["name", "fatherNameLatin", null]);
  // The same title twice: only the first is used.
  assert.deepEqual(guessMapping(["Passeport", "Passeport"]), ["passport", null]);
  assert.equal(findTitles([["a", "b"], ["1", "2"]]), -1);
});

test("an Excel file with a title line, empty lines, mixed alphabets and damaged cells", async () => {
  const sheets = await openList(new Blob([readFileSync(new URL("./fixtures/pilgrims.xlsx", import.meta.url))]));
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Pèlerins"]); // the empty sheet is left out
  const { table } = sheets[0];
  const titles = findTitles(table);
  assert.equal(titles, 2);
  const lines = readLines(table, titles, guessMapping(table[titles]), "جزائري", TODAY);
  assert.deepEqual(lines.map((line) => line.id), [4, 5, 6, 8, 10]); // as Excel numbers them
  const [karim, salima, mohamed, again, noName] = lines;
  assert.deepEqual(karim.problems, {});
  assert.equal(karim.values.name, "كريم بن علي");
  assert.equal(karim.values.lastNameLatin, "BENALI");
  assert.equal(karim.values.dateOfBirth, "1980-01-21");
  assert.equal(karim.values.phone, "0550112233");
  assert.equal(karim.values.nationality, "جزائري");
  assert.deepEqual(Object.keys(salima.problems), ["nin"]);
  assert.equal(salima.values.dateOfBirth, "1975-03-05");
  assert.deepEqual(Object.keys(mohamed.problems).sort(), ["dateOfBirth", "passportExpiry"]);
  assert.equal(mohamed.values.passport, "AB1234");
  assert.deepEqual([...repeatedLines(lines)], [[again.id, karim.id]]);
  assert.equal(isComplete(karim), true);
  assert.equal(isComplete(mohamed), false);
  assert.equal(isComplete(withoutBadValues(mohamed)), true);
  assert.equal(hasName(noName.values), true);
});

test("the pilgrim's papers: a father's name in either alphabet, a vaccine date, a relative's phone", () => {
  const [line, other] = readLines(
    [["Nom", "Nom du père", "Date du vaccin", "Tél. d'urgence"], ["BENALI", "محمد", "01/10/2026", 550112233], ["SAIDI", "MOHAMED", "01/10/2030", "néant"]],
    0, ["name", "fatherNameLatin", "meningitisDate", "contactPhone"], "DZ", TODAY,
  );
  assert.deepEqual([line.values.fatherName, line.values.fatherNameLatin], ["محمد", ""]);
  assert.deepEqual([line.values.meningitisDate, line.values.contactPhone], ["2026-10-01", "0550112233"]);
  assert.equal(other.values.fatherNameLatin, "MOHAMED");
  assert.deepEqual([other.problems.meningitisDate.kind, other.problems.contactPhone.kind], ["dateRange", "phone"]);
});

test("a corrected value is checked again", () => {
  const [line] = readLines([["Nom", "Tél"], ["BENALI", "néant"]], 0, ["name", "phone"], "DZ", TODAY);
  assert.equal(line.values.name, ""); // Latin letters go to the Latin name
  assert.equal(line.values.nameLatin, "BENALI");
  assert.equal(withValue(line, "phone", "0550112233").problems.phone, undefined);
  assert.equal(withValue(line, "phone", "05").problems.phone.kind, "phone");
  assert.equal(withValue(line, "phone", "").problems.phone, undefined);
});

test("what is sent: the Latin name stands in for a missing Arabic one", () => {
  const [latin, arabic] = readLines(
    [["Prénom", "Nom"], ["Karim", "BENALI"], ["كريم", "بن علي"]], 0, ["firstNameLatin", "lastNameLatin"], "DZ", TODAY,
  ).map((line) => toImportRow(line.values));
  assert.deepEqual([latin.name, latin.nameLatin, latin.firstName, latin.lastName], ["Karim BENALI", "Karim BENALI", "Karim", "BENALI"]);
  assert.deepEqual([arabic.name, arabic.nameLatin, arabic.firstName, arabic.firstNameLatin], ["كريم بن علي", "", "كريم", ""]);
});

test("a long list is cut into requests the API accepts, in order", () => {
  const rows = Array.from({ length: 230 }, (_, i) => ({ i }));
  assert.deepEqual(inRequests(rows).map((part) => part.length), [100, 100, 30]);
  assert.deepEqual(inRequests(rows).flat(), rows);
  const heavy = Array.from({ length: 10 }, () => ({ notes: "ملاحظة ".repeat(3000) }));
  for (const part of inRequests(heavy)) assert.ok(JSON.stringify(part).length < 100_000);
  assert.deepEqual(inRequests([]), []);
});

test("CSV: separators, quotes, new lines and Windows Arabic", () => {
  assert.deepEqual(parseCsv('a;b\r\n"x;1";"dit ""oui"""\r\n'), [["a", "b"], ["x;1", 'dit "oui"']]);
  assert.deepEqual(parseCsv('"a","b"\n"1\n2",3'), [["a", "b"], ["1\n2", "3"]]);
  assert.deepEqual(parseCsv("nom\ttel\nx\t1"), [["nom", "tel"], ["x", "1"]]);
  assert.equal(decodeText(Uint8Array.from([0xc7, 0xe1, 0xc7, 0xd3, 0xe3])), "الاسم");
  assert.equal(decodeText(new TextEncoder().encode("\uFEFFالاسم;é")), "الاسم;é");
});

test("files that are not lists are refused, with the reason", async () => {
  const reason = (bytes) => openList(new Blob([Uint8Array.from(bytes)])).then(() => "opened", (error) => error.problem);
  assert.equal(await reason([0xd0, 0xcf, 0x11, 0xe0, 1, 2]), "oldExcel");
  assert.equal(await reason([0xff, 0xd8, 0xff, 0, 1]), "notList");
  assert.equal(await reason(zipSync({ "photo.jpg": Uint8Array.from([1]) })), "notList");
  assert.equal(await reason([]), "emptyList");
  assert.equal(await reason([...new TextEncoder().encode(" ; \n;")]), "emptyList");
});

test("a ZIP of photos: folders and hidden files left out, the others named", async () => {
  const bytes = (n) => Uint8Array.from([n]);
  const zip = new File([zipSync({
    "groupe/": new Uint8Array(), "groupe/1.jpg": bytes(1), "groupe/2.JPEG": bytes(2), "بطاقة.png": bytes(3),
    "groupe/liste.pdf": bytes(4), "__MACOSX/groupe/._1.jpg": bytes(5), "groupe/.DS_Store": bytes(6),
  })], "groupe.zip");
  const { photos, ignored } = await openPhotos([zip, new File([bytes(9)], "seule.webp"), new File([bytes(8)], "note.txt")]);
  assert.deepEqual(photos.map((photo) => photo.name), ["1.jpg", "2.JPEG", "بطاقة.png", "seule.webp"]);
  assert.deepEqual(ignored, ["liste.pdf", "note.txt"]);
  const second = await photos[1].open();
  assert.deepEqual([second.type, ...new Uint8Array(await second.arrayBuffer())], ["image/jpeg", 2]);

  const refused = (files) => openPhotos(files).then(() => "opened", (error) => error.problem);
  assert.equal(await refused([new File([bytes(1)], "x.zip")]), "notZip");
  assert.equal(await refused([new File([bytes(1)], "x.pdf")]), "noPhoto");
  // Protected by a password: bit 0 of the flags in the list that ends the ZIP.
  const locked = zipSync({ "1.jpg": bytes(1) });
  locked[locked.findIndex((_, i) => locked[i] === 0x50 && locked[i + 1] === 0x4b && locked[i + 2] === 1 && locked[i + 3] === 2) + 8] |= 1;
  assert.equal(await refused([new File([locked], "x.zip")]), "notZip");
  const many = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`${i}.jpg`, bytes(1)]));
  assert.equal(await refused([new File([zipSync(many)], "x.zip")]), "tooManyPhotos");
});

// ---- What may be saved -----------------------------------------------------

const NOBODY = { holder: null, similar: null };
const person = (id, values = {}, more = {}) => {
  const [line] = readLines([["x"], ["BENALI Karim"]], 0, ["nameLatin"], "DZ", TODAY);
  return { ...line, id, values: { ...line.values, passport: `10000000${id}`, ...values }, ...more };
};
const answered = (lines, answer = NOBODY) => new Map(lines.map((line) => [questionOf(line), answer]));
const statuses = (lines, answers = answered(lines), required) => review(lines, answers, required).map(({ status }) => status);

test("only a line that is checked, complete and new is ready", () => {
  assert.deepEqual(statuses([person(1)]), ["ready"]);
  assert.deepEqual(statuses([person(1)], new Map()), ["checking"]);
  assert.deepEqual(statuses([person(1, { nameLatin: "" })]), ["fix"]);
  assert.deepEqual(statuses([person(1, { passport: "" })], undefined, ["passport"]), ["fix"]);
  assert.deepEqual(statuses([person(1, {}, { refusal: "no" })]), ["fix"]);
  assert.deepEqual(statuses([person(1, {}, { problems: { phone: { kind: "phone", raw: "x" } } })]), ["fix"]);
  // A photo's line waits until someone has compared it, even when everything else is fine.
  assert.deepEqual(statuses([person(1, {}, { compared: false }), person(2, {}, { compared: true })]), ["compare", "ready"]);
  assert.deepEqual(statuses([person(1, {}, { pending: "reading" }), person(2, {}, { pending: "failed" })]), ["reading", "failed"]);
});

test("someone the agency already has is never added without a decision", () => {
  const known = { holder: { field: "passport", id: "c1", name: "Karim" }, similar: null };
  const similar = { holder: null, similar: { id: "c1", name: "Karim", passport: "9", dateOfBirth: null } };
  const line = person(1, {}, { compared: true });
  assert.deepEqual(statuses([line], answered([line], known)), ["known"]);
  assert.deepEqual(statuses([line], answered([line], similar)), ["similar"]);
  assert.deepEqual(statuses([{ ...line, notSame: "c1" }], answered([line], similar)), ["ready"]);
  // The decision was about one customer: another one who looks like the line is a new question.
  assert.deepEqual(statuses([{ ...line, notSame: "c2" }], answered([line], similar)), ["similar"]);
});

test("the same passport twice: one line is kept, the other takes over when the first is left out", () => {
  const twice = [person(1), person(2, { passport: "100 000 001" })];
  assert.deepEqual(statuses(twice), ["ready", "repeated"]);
  assert.deepEqual(statuses([{ ...twice[0], skipped: true }, twice[1]]), ["skipped", "ready"]);
  assert.deepEqual(statuses([{ ...twice[0], saved: { id: "c", name: "x" } }, twice[1]]), ["saved", "repeated"]);
});

test("the API is asked once per person, and again when a number changes", () => {
  const lines = [person(1), person(2, { passport: "100000001" }), person(3, {}, { skipped: true }), person(4, { nameLatin: "" })];
  assert.equal(openQuestions(lines, new Map()).length, 1);
  const answers = answered(lines);
  assert.deepEqual(openQuestions(lines, answers), []);
  assert.equal(openQuestions([withValue(lines[0], "passport", "200000001")], answers).length, 1);
});

test("after a photo, the next one that waits for someone", () => {
  const lines = [person(1, {}, { compared: false }), person(2), person(3, {}, { compared: false }), person(4, {}, { pending: "reading" })];
  const reviewed = review(lines, answered(lines));
  assert.equal(nextToDo(reviewed, 1), 3);
  assert.equal(nextToDo(reviewed, 3), 1);
  assert.equal(nextToDo(review([lines[0]], answered(lines)), 1), null);
});

test("leaving empty what was not understood keeps a number that may have lost its zeros", () => {
  const [line] = readLines([["Nom", "Tél", "Passeport"], ["BENALI", "néant", 12345678]], 0, ["name", "phone", "passport"], "DZ", TODAY);
  assert.deepEqual(line.flagged, ["passport", "phone"]);
  const left = withoutBadValues(line);
  assert.deepEqual([left.values.phone, left.values.passport, Object.keys(left.problems)], ["", "12345678", ["passport"]]);
});
