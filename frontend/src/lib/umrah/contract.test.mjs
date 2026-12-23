import assert from "node:assert/strict";
import { test } from "node:test";
import { contractAmounts, fullAddress } from "./contract.ts";

test("a booking's price, what was paid and what is left", () => {
  assert.deepEqual(contractAmounts({ total: 400000, paidAmount: 250000, remaining: 150000, cancellationFees: 0, refundDue: 0 }), {
    price: 400000,
    fees: 0,
    paid: 250000,
    remaining: 150000,
  });
});

test("after a withdrawal, the fee and the money to give back are apart from the price", () => {
  // Two at 200 000, all paid; one left, 100 000 kept and 100 000 still to give back.
  const amounts = contractAmounts({ total: 400000, paidAmount: 400000, remaining: 0, cancellationFees: 200000, refundDue: 100000 });
  assert.deepEqual(amounts, { price: 200000, fees: 100000, paid: 300000, remaining: 0 });
  assert.equal(amounts.price + amounts.fees - amounts.paid, amounts.remaining);
});

test("centimes stay exact", () => {
  assert.equal(contractAmounts({ total: 0.3, paidAmount: 0.3, remaining: 0, cancellationFees: 0.1, refundDue: 0.1 }).price, 0.2);
});

test("an address with its commune and wilaya, each written once", () => {
  assert.equal(fullAddress({ address: "12 rue Didouche", commune: "Bab Ezzouar", wilaya: "Alger" }), "12 rue Didouche - Bab Ezzouar - Alger");
  assert.equal(fullAddress({ address: "12 rue Didouche", commune: null, wilaya: "Alger" }), "12 rue Didouche - Alger");
  assert.equal(fullAddress({ address: "Bab Ezzouar, Alger", commune: "Bab Ezzouar", wilaya: "Alger" }), "Bab Ezzouar, Alger");
  assert.equal(fullAddress({ address: null, commune: "Oran", wilaya: "Oran" }), "Oran");
  assert.equal(fullAddress({ address: null, commune: null, wilaya: null }), "");
});
