import assert from "node:assert/strict";
import { test } from "node:test";
import { editOf } from "./edit.ts";
import { runSave } from "./save.ts";

const lost = () => Object.assign(new Error("no answer"), { unsure: true });
const refused = (code, more = {}) => Object.assign(new Error(code), { body: { code, ...more } });
const moved = (current) =>
  refused("changed_meanwhile", { message: "", changes: Object.keys(current).map((field) => ({ field, by: "سمير", own: false, at: null })), current });

/** An API giving `answers` one after the other, and a person giving `replies`. */
function setup(answers, replies = []) {
  const sent = [];
  const asked = [];
  const answer = async (method, path, body, { key }) => {
    sent.push({ method, path, body, key });
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const transport = { post: (...args) => answer("POST", ...args), patch: (...args) => answer("PATCH", ...args) };
  let settled = 0;
  const ask = {
    unsure: async () => (asked.push("unsure"), replies.shift()),
    changed: async (conflict) => (asked.push(conflict), replies.shift()),
    settled: () => void settled++,
  };
  return { sent, asked, run: (action) => runSave(action, transport, ask), settled: () => settled };
}

test("a save that is answered asks nothing", async () => {
  const { sent, asked, run, settled } = setup([{ id: 1 }]);
  assert.deepEqual(await run((save) => save.post("/p", { a: 1 })), { kind: "saved", data: { id: 1 }, nothing: false });
  assert.match(sent[0].key, /^[0-9a-f-]{36}$/);
  assert.deepEqual([asked.length, settled()], [0, 1]);
});

test("no answer: the same thing goes again with the same key, as often as the person wants", async () => {
  const { sent, asked, run } = setup([lost(), refused("still_saving"), { id: 1 }], ["again", "again"]);
  let amount = 5;
  const action = (
    (body) => (save) =>
      save.post("/p", body)
  )({ amount: amount++ });
  assert.equal((await run(action)).kind, "saved");
  assert.equal(asked.length, 2);
  assert.equal(new Set(sent.map(({ key }) => key)).size, 1);
  assert.deepEqual(
    sent.map(({ body }) => body.amount),
    [5, 5, 5],
  );
});

test("another save has another key", async () => {
  const { sent, run } = setup([1, 2]);
  await run((save) => save.post("/p", { a: 1 }));
  await run((save) => save.post("/p", { a: 1 }));
  assert.notEqual(sent[0].key, sent[1].key);
});

test("two requests of one save have a key each, and keep it", async () => {
  const { sent, run } = setup([1, lost(), 1, 2], ["again"]);
  await run(async (save) => {
    await save.post("/a");
    return save.post("/b");
  });
  assert.equal(sent[0].key, sent[2].key);
  assert.equal(sent[1].key, sent[3].key);
  assert.notEqual(sent[0].key, sent[1].key);
});

test("the person leaves to look in the list; a save recorded before says so", async () => {
  assert.deepEqual(await setup([lost()], ["leave"]).run((save) => save.post("/p")), { kind: "left" });
  assert.equal((await setup([lost(), refused("already_saved")], ["again"]).run((save) => save.post("/p"))).kind, "recorded");
});

test("refused at the door after a try without an answer: still unsure, and the same key", async () => {
  const door = Object.assign(new Error("sign in"), { status: 401 });
  const { sent, asked, run } = setup([lost(), door, { id: 1 }], ["again", "again"]);
  assert.equal((await run((save) => save.post("/p"))).kind, "saved");
  assert.equal(asked.length, 2);
  assert.equal(new Set(sent.map(({ key }) => key)).size, 1);
  // Without that first try it is a plain refusal.
  assert.equal((await setup([door]).run((save) => save.post("/p"))).kind, "failed");
});

test("a refusal is a refusal; a request sent outside the save is never repeated", async () => {
  const no = refused("no");
  assert.deepEqual(await setup([no]).run((save) => save.post("/p")), { kind: "failed", error: no });
  const plain = lost();
  const { asked, run } = setup([]);
  assert.deepEqual(await run(async () => Promise.reject(plain)), { kind: "failed", error: plain });
  assert.equal(asked.length, 0);
});

const record = { phone: "1", address: "a" };
const edit = editOf(record, { phone: "3", address: "b" }, record);
const NAMES = { phone: "Phone" };

test("an edit sends the changes with their base, and no key", async () => {
  const { sent, run } = setup([{ ok: true }]);
  assert.equal((await run((save) => save.edit("/c", edit))).kind, "saved");
  assert.deepEqual(sent[0], { method: "PATCH", path: "/c", key: undefined, body: { phone: "3", address: "b", base: { phone: "1", address: "a" } } });
});

test("a colleague's change: mine goes over what was shown", async () => {
  const { sent, asked, run } = setup([moved({ phone: "2" }), { ok: true }], ["mine"]);
  assert.equal((await run((save) => save.edit("/c", edit, NAMES))).kind, "saved");
  assert.deepEqual(asked[0].mine, { phone: "3", address: "b" });
  assert.equal(asked[0].names, NAMES);
  assert.deepEqual(sent[1].body, { phone: "3", address: "b", base: { phone: "2", address: "a" } });
});

test("theirs stays, and the rest is saved; with nothing left, nothing is sent and nothing says saved", async () => {
  const some = setup([moved({ phone: "2" }), { ok: true }], ["theirs"]);
  assert.equal((await some.run((save) => save.edit("/c", edit))).nothing, false);
  assert.deepEqual(some.sent[1].body, { address: "b", base: { address: "a" } });
  const all = setup([moved({ phone: "2", address: "c" })], ["theirs"]);
  assert.deepEqual(await all.run((save) => save.edit("/c", edit)), { kind: "saved", data: null, nothing: true });
  assert.equal(all.sent.length, 1);
});

test("what was decided is not asked again when the rest is sent again", async () => {
  const { sent, asked, run } = setup([moved({ phone: "2", address: "c" }), lost(), { id: 1 }], ["theirs", "again"]);
  const outcome = await run(async (save) => {
    const kept = await save.edit("/c", editOf(record, { phone: "3", address: "b" }, record));
    return save.post("/p", { kept });
  });
  assert.equal(outcome.kind, "saved");
  // Something was recorded: the page says so.
  assert.equal(outcome.nothing, false);
  assert.equal(asked.length, 2);
  assert.deepEqual(
    sent.map(({ path }) => path),
    ["/c", "/p", "/p"],
  );
  assert.equal(sent[1].key, sent[2].key);
});

test("changed again while the person was choosing: they are asked again", async () => {
  const { asked, run } = setup([moved({ phone: "2" }), moved({ phone: "9" }), { ok: true }], ["mine", "mine"]);
  assert.equal((await run((save) => save.edit("/c", edit))).kind, "saved");
  assert.equal(asked.length, 2);
});

test("back to the window: nothing is sent, nothing is lost", async () => {
  const { sent, run } = setup([moved({ phone: "2" })], ["back"]);
  assert.deepEqual(await run((save) => save.edit("/c", edit)), { kind: "back" });
  assert.equal(sent.length, 1);
});
