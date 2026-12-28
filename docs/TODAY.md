# "Today", the home page

Interface audit, piece 4 (docs/UI_AUDIT_2026-12.md). The home page answers
"what do I do now?" before "how much did we make?".

## Step A (2026-12-28): the day's work

From top to bottom:

1. **Four entries**: booking, Umrah, payment, customer. Each opens its window on
   the page. Umrah asks first for which open programme.
2. **Licence and insurance** about to end (admins).
3. **Who to call** (`WhoToCall.tsx`): late payments, then those due within 7 days
   (`callOrder` in `lib/payments/due.ts`), with call, WhatsApp and collect.
4. **Travelling within 7 days** (`Travelling.tsx`): those leaving today or tomorrow
   who still owe money come first, in red (`lib/payments/travel.ts`). A passport
   that ends less than 6 months after the trip is written under the name. An Umrah
   group is one line, with how many of its bookings are not fully paid.
5. **Next Umrah groups** (`NextGroups.tsx`): days left, seats, and files that miss a
   paper the agency asks for. Under them, the number of passports that end within
   6 months, which opens the list of those customers (`/customers?passport=ending`).
6. **My tasks**, then **the figures** the page used to begin with (`Totals.tsx`).

### Reminders

Decided with the user on 2026-12-28:

- After pressing call or WhatsApp, a window asks "was this customer reminded?". The
  app cannot know: opening WhatsApp does not prove that a message was sent.
- "Yes" writes the day and the person under the debt, on the home page, in the debts
  window and on the customer's page (`payments/DebtContact.tsx`), and one line in
  the activity log.
- The customer then goes below those nobody has reminded, for 3 days, the day itself
  included (`REMINDED_DAYS`). Still not paid, they come back up.

Table `PaymentReminder`; `POST /finance/reminders/:bookingId {channel}`, for a booking
of any branch of the agency, since any may receive its money. `GET /finance/debts`
and the customer's account carry the last one in `reminded`.

### Branches

Debts and departures follow the branch chosen in the bar; an employee sees their own
branch. Umrah programmes and customers are shared by the agency.

Tests: `backend/test/e2e/today.e2e-spec.ts`, `due.test.mjs`, `travel.test.mjs`.

## Step B (2026-12-28): the day of each employee

### "The day" (`TeamDay.tsx`, `GET /finance/day?date`)

Between the day's work and the figures, for today or yesterday. One line for each person
who did something, and a total:

- **Sold**: bookings they made that day, ordinary and Umrah, once confirmed. A cancelled
  one counts for the fee kept, as in the profit report. Those still to confirm are
  counted apart.
- **Collected** and **given back**: money that counts that day (`countedOn`), for the
  person who recorded it. Collected less given back is the figure of the card
  "collected (today)". Cheques dated that day wait beside it, uncounted; once the bank
  clears one, it counts on that day, for the person who received it.
- **Till**: the gap of each till closed that day, with its reason, or since when it is
  open. In the total, what is missing and what is too much are kept apart: one does not
  make up for the other.

Decided with the user on 2026-12-28: those with the right to see the whole journal
(`journal.all`) see everyone, in the branches they may read. The others see only their
own line (`journalScope`), even when it is empty.

### Debts window

A search by name, phone, booking number, destination or programme; the counts on the
filters and the sums are those of what was found. A fourth filter, "leaving today or
tomorrow" (`debtGroups().leaving`), whatever the last day to pay. "Travelling within
7 days" on the home page links to it.

Tests: `backend/test/e2e/day.e2e-spec.ts`, `due.test.mjs`.
