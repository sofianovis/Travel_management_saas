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

## Step B (to do)

"The day" of each employee: sold, collected, given back, till gap. Those who may see
the whole journal (`journal.all`) see everyone; the others only themselves. And in the
debts window: a search, and "leaves today without paying".
