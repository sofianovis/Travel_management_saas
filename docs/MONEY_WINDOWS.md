# The money windows

Step B of piece 1 of the interface audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md), findings A3 to A8, A13, B7
and B15). How cash, tills, cancelled bookings and banned customers work since 2026-12-27.

## 1. Decisions (2026-12-27)

| Question | Decision |
|---|---|
| Who cancels a payment typed by mistake | Who typed it, while their till is open; after that, a manager. Always with a reason |
| Cash without an open till | A warning; each agency can choose to refuse it (Settings, "Till") |
| A gap when the till is closed | The reason is compulsory |
| A banned customer in an ordinary booking | A warning, and only a manager may go on |
| Money for another branch's booking | Yes, with the name of both branches on the entry |
| Colleagues' till history | Managers only |

"A manager" is a right the admin can give or take: `payment.cancel`, `banned.accept`, and `journal.all` for the
tills of colleagues. Branch managers have all three by default.

## 2. Cash and the till

- An entry is counted in the till of the person who records it, if it is open **in the branch the entry is filed in**
  (`tillFor`, `backend/src/shifts/till.ts`). Money moved on a booking by an admin follows the till they opened.
- With no till open, the window says that this cash will be counted nowhere and offers "open my till". The drawer
  must be counted before this payment's cash goes in.
- An agency that opened no till for 30 days does not use them: no warning. "Refuse" applies to everyone, admins
  included, even in such an agency.
- **Closing** shows expected, counted and gap on one screen. A gap needs a reason (3 characters at least), then a question is asked:
  closing is final. If an entry arrived since the window was read, it is refused with the new amount (409 `till_moved`).
- The sheet holds the opening amount, cash in and out, expected, counted, gap, reason, and the entries with the
  cancelled ones crossed out. Any closed till can be printed again from the history.
- A payment and a closing at the same moment always add up: the till's row is held while the entry is written.

## 3. The receipt, right after the payment

Since 2026-12-28 (audit piece 3, step B). Once money is recorded, the same window says "Saved" and offers three things:
print the receipt, send it on WhatsApp, or close. This holds for:

- a payment or a refund on a booking, Umrah included, wherever the window was opened;
- a new booking, ordinary or Umrah, saved with a first payment (without one, a short message as before);
- money received, recorded on the finance page. An expense keeps its short message.

The window shows what is left to pay and by when. The WhatsApp message says the same, in the language of the page, with the
number of the receipt; a cheque says that the bank has still to pay it. "All is paid" is never sent while any cheque of the
booking waits at the bank. The number is the booking's, or else the one on the customer's file; without either, the window
says so.

The API sends the entry back with the payment (`receipt`, `backend/src/finance/receipt.ts`): the person who took the money can
print it even when the booking is another branch's.

**Earlier payments** are listed in the payment window, each with its receipt. A line that was cancelled, or a cheque that
bounced, has none. Money given back while cancelling a booking or withdrawing a pilgrim is printed from that list.

**A new customer inside the booking window**: "New customer" opens the small form Umrah already had
(`components/customers/QuickCustomer.tsx`), with the name and phone already typed. It names a customer who looks like the
same person. The booking cannot be saved until the small form is finished or cancelled.

## 4. A payment typed by mistake

"Recorded operations" in the payment window lists what the booking received, each with "Cancel this payment" for
those who may (`voidProblem`, `backend/src/finance/void-rules.ts`). The line stays, crossed out, with the reason and
the name. The booking owes the amount again.

- Recorded while no till was open: only a manager can cancel it.
- Cancelled after its till was closed: the closed till keeps the figures that were signed, and its sheet says so. To
  record the right payment without counting the cash twice, tick "this cash was already counted in a closed till".
- Refused when part of it was given back since, or when what is left would not cover a cheque still waiting.
- **Umrah, after a withdrawal** (`keptAfterVoid`): a fee kept is owed again, even when everyone withdrew, so the right
  payment can take its place. A refund promised only because of the mistake disappears with it. The activity log says
  when the deposit is no longer complete.
- Lowering a price once money was recorded needs the discount right, even if that payment was cancelled since.

**Known limits.** A refund typed by mistake cannot be cancelled: record a new payment. After a withdrawal, a payment
that was real but typed wrong, and that covered a promised refund, cannot be typed again above what the booking owes.

## 5. Cancelling and reopening a booking

- What was paid can be given back now, in part, **later**, or kept as a fee. "Later" is written on the booking
  (`refundDue`): on its row, on its receipt, in the export, and under the filter "money to give back", until someone
  who may refund gives it back.
- The cost a cancellation replaces is kept (`costBeforeCancel`) and comes back when the booking is reopened. Bookings
  cancelled before this version have none: their cost must be typed again.
- Reopening drops the promise: the money counts as paid again. The page asks first and the activity log keeps it.
- Several bookings at once: a question first, with their number and total price. Paid ones are cancelled one by one.
- The page sends what it showed as paid (`paidAmount`). If a colleague received money since, cancelling or withdrawing
  is refused (409, `backend/src/finance/paid-moved.ts`): that money must not become a fee without anyone choosing it.

## 6. The finance page's window

- An expense starts without a category, and one must be chosen.
- A customer's payment waits for the list of their unpaid bookings. If it cannot load, the window says so, offers
  "try again" and records nothing meanwhile.
- A booking is also found by the number on its receipt, in any branch. A number typed but not searched is searched
  first when "record" is pressed.
- The entry of a booking of another branch names both branches, on screen and on the voucher. The other branch sees
  this payment, not the booking's others; giving money back stays with the booking's branch.

## 7. Banned customers

Choosing one in the booking window shows a red notice. Staff cannot go on; a manager ticks a box, and the activity log
keeps it. The same when a cancelled booking is reopened, or moved to such a customer. A booking already running is
still edited and paid by everyone. Anyone may put a customer on the blacklist; taking one off needs the same right.
Umrah programmes refuse banned customers, as before.

Tests: `backend/test/e2e/money-windows.e2e-spec.ts`, `void-rules.spec.ts`, `umrah-rules.spec.ts`, and
`frontend/src/lib/payments/till.test.mjs`.
