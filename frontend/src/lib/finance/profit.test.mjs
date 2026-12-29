import assert from "node:assert/strict";
import { test } from "node:test";
import { profitTone, profitTrust } from "./profit.ts";

test("a profit is only as good as the costs entered", () => {
  assert.equal(profitTrust({ costs: 50000, withoutCost: 0 }), "exact");
  // Nothing sold, or a cancelled booking that cost nothing.
  assert.equal(profitTrust({ costs: 0, withoutCost: 0 }), "exact");
  assert.equal(profitTrust({ costs: 50000, withoutCost: 2 }), "atMost");
  assert.equal(profitTrust({ costs: 0, withoutCost: 2 }), "unknown");
});

test("green is for a gain that is certain, red for a loss that is", () => {
  assert.equal(profitTone("exact", 100), "gain");
  assert.equal(profitTone("exact", -1), "loss");
  assert.equal(profitTone("atMost", 100), "unsure");
  assert.equal(profitTone("atMost", -1), "loss");
  assert.equal(profitTone("unknown", 100), "unsure");
});
