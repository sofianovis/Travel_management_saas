import assert from "node:assert/strict";
import { test } from "node:test";
import { shareOut, textMatcher } from "./search-text.ts";

test("a name is found without its hamza, a phone however it is written", () => {
  assert.equal(textMatcher("اسماء")(["أسماء بن علي"]), true);
  assert.equal(textMatcher("علي فاطمه")(["فاطمة علي"]), true);
  assert.equal(textMatcher("0550112233")([], ["0550 11 22 33"]), true);
  assert.equal(textMatcher("021")([], ["021 45 67 89"]), true);
  assert.equal(textMatcher("213456")([], ["0661 45 60 00"]), false);
  assert.equal(textMatcher("+213 550")([], ["0550 11 22 33"]), true);
  assert.equal(textMatcher("اسماء")(["سمير"], ["0550 11 22 33"]), false);
  assert.equal(textMatcher(" ")(["سمير"]), false);
});

test("each kind of result keeps its places", () => {
  const many = Array.from({ length: 30 }, (_, i) => `c${i}`);
  assert.deepEqual(shareOut([many, ["b1", "b2"], []], 6), ["c0", "c1", "c2", "c3", "b1", "b2"]);
  assert.deepEqual(shareOut([many, many, many], 4).length, 4);
  assert.deepEqual(shareOut([["a"], ["b"]], 10), ["a", "b"]);
  assert.deepEqual(shareOut([], 10), []);
});
