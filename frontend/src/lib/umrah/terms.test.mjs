import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceDate, depositFor, isClaimable, missingDeposit, mostKept, settleFee } from "./terms.ts";

test("the deposit is counted per person, as the API does", () => {
  assert.equal(depositFor({ deposit: { unit: "percent", value: 30 } }, [200000, 100000.55]), 90000.17);
  assert.equal(depositFor({ deposit: { unit: "amount", value: 50000 } }, [200000, 200000, 15000]), 115000);
  assert.equal(depositFor({ deposit: null }, [200000]), 0);
  assert.equal(depositFor(null, [200000]), 0);
});

test("the balance follows the departure", () => {
  assert.equal(balanceDate(30, "2027-02-20"), "2027-01-21");
  assert.equal(balanceDate(0, "2027-02-20"), "2027-02-20");
  assert.equal(balanceDate(null, "2027-02-20"), "");
  assert.equal(balanceDate(30, null), "");
});

test("fees kept earlier do not count towards the deposit", () => {
  assert.equal(missingDeposit({ deposit: 60000, paidAmount: 40000, cancellationFees: 0 }), 20000);
  assert.equal(missingDeposit({ deposit: 60000, paidAmount: 80000, cancellationFees: 30000 }), 10000);
  assert.equal(missingDeposit({ deposit: 60000, paidAmount: 60000, cancellationFees: 0 }), 0);
});

/** Two people at 200 000, one leaves. */
const one = (paidAmount, over = {}) => ({ booking: { total: 400000, paidAmount, pendingAmount: 0 }, leaving: [200000], claimable: true, ...over });

test("the rest goes back once the fee is kept", () => {
  assert.deepEqual(settleFee(one(400000), 100000), { kept: 100000, refund: 100000, refundNow: 100000, added: 0 });
  assert.deepEqual(settleFee(one(400000), 0), { kept: 0, refund: 200000, refundNow: 200000, added: 0 });
});

test("what payments do not cover joins the bill, if the agency claims it", () => {
  assert.deepEqual(settleFee(one(250000), 100000), { kept: 100000, refund: 0, refundNow: 0, added: 50000 });
  assert.deepEqual(settleFee(one(250000, { claimable: false }), 100000), { kept: 50000, refund: 0, refundNow: 0, added: 0 });
  assert.deepEqual(settleFee(one(100000), 100000), { kept: 100000, refund: 0, refundNow: 0, added: 100000 });
});

test("a cheque the bank has not cleared does not go back yet", () => {
  const booking = { total: 400000, paidAmount: 400000, pendingAmount: 350000 };
  assert.deepEqual(settleFee(one(0, { booking }), 100000), { kept: 100000, refund: 100000, refundNow: 50000, added: 0 });
});

test("no more than the price of those who leave, or than what was paid for them", () => {
  assert.equal(mostKept(one(250000)), 200000);
  assert.equal(mostKept(one(250000, { claimable: false })), 50000);
  assert.equal(mostKept(one(150000, { claimable: false })), 0);
});

test("the agency's rule decides, with someone left or not", () => {
  assert.deepEqual(
    ["staying", "always", "never"].map((claim) => [isClaimable(claim, true), isClaimable(claim, false)]),
    [
      [true, false],
      [true, true],
      [false, false],
    ],
  );
});
