# Phase 1: control

Detailed plan, 2026-12-20. All seven pieces are built (2026-12-20 to 22). Piece 6
sends real emails once an email service is set up (decision 5).
Part of [PRODUCT_PLAN_2027.md](PRODUCT_PLAN_2027.md).

**Goal:** an owner can give the program to employees without being present:
everyone does only what they are allowed to, nothing about money disappears, and
the owner sees what the agency really earns.

Seven pieces, each built, tested, shown and committed before the next one.

| # | Piece | Size | Database change |
|---|---|---|---|
| 1 | Protected history (**done**) | small | yes |
| 2 | No duplicate customers (**done**) | small | yes |
| 3 | Rights per employee (**done**) | large | yes |
| 4 | Profit report (**done**) | medium | no |
| 5 | Complete documents (**done**) | medium | yes |
| 6 | Password reset by email (**done**) | medium | yes |
| 7 | Two-step sign-in (**done**) | medium | yes |

Pieces 6 and 7 come last: they are only needed before going online.

---

## 1. Protected history

**Today**
- An admin can delete a paid booking. The money is refunded in the journal, but
  the booking is gone and its number is missing from the series.
- Changing the price or the cost of a booking, the prices of an Umrah programme
  or the description of a manual entry leaves no trace in the activity log.
- Only the program protects the journal. Nothing in the database does.

**New rules**
- A booking that ever had a payment, even one fully refunded, can be cancelled but
  not deleted. Same for an Umrah programme with such a booking: close it instead.
- A booking entered by mistake, with no money on it, can still be deleted.
- Those changes are logged with the old and the new value.
- The database itself refuses to delete a journal line or change its amount, type,
  method, date or number. A wrong entry is voided, as today.
- An agency that has journal lines can be suspended, but no longer deleted, by the
  platform admin.

This reverses the decision of 2026-12-13 ("deleting a paid booking refunds it").

It also prepares the rules on accounting and till software that apply from
2027-01-01 (unalterable data). It is not a compliance certificate: the official
models are to be checked with an accountant.

**Screens:** "Delete" is offered only when it is possible; otherwise "Cancel".

**Done (2026-12-20)**
- The database refuses to delete or rewrite a journal line (trigger), and to delete
  a booking or an agency that has any (foreign keys). Migration
  `20261224000000_permanent_ledger`, described in `backend/prisma/MIGRATIONS.md`.
- It also keeps a line's status moving forward only: a voided or bounced entry
  cannot be brought back.
- Bookings and Umrah programmes carry `everPaid`, which decides the button shown.
  A programme that cannot be deleted offers "Close registration" instead.
- New lines in the activity log, in both languages: price or cost of a booking,
  prices and costs of a programme, description of a manual entry. Deleting a
  programme is logged too; it left no trace before.
- Bookings deleted before this date cannot come back: their journal lines stay,
  with the booking number but without a link.

## 2. No duplicate customers

**Today:** the same passport can be entered twice. The local database already has
one passport and one national number used twice in the same agency.

**New rules**
- In one agency, a passport number and a national number (NIN) belong to one
  customer only.
- Spaces, dashes and lower case no longer hide a duplicate.
- Customers without a passport are still accepted (children, renewal under way).
- The message names the existing customer and opens their file.

**Before it goes in:** existing duplicates are listed, and you choose which file is
right. Nothing is merged or deleted automatically.

**Done (2026-12-20)**
- The local data had no real duplicate: the "repeated" numbers were two empty
  fields. They are now stored as blank.
- Numbers are stored clean: capitals and digits only, without spaces, dashes,
  dots or slashes; Arabic digits become 0-9. Other characters are refused.
- The database refuses a second customer with the same number in an agency
  (unique indexes) and any number not in its clean form (CHECK). Migration
  `20261225000000_unique_customer_documents`: if duplicates exist, it stops,
  lists them and changes nothing (`backend/prisma/MIGRATIONS.md`).
- The customer form and the quick form of an Umrah booking warn as soon as a
  known number is typed: "Open file" on the customers page, "Use this file" in
  the booking, which picks the existing customer instead of creating one.
- Searching "ab 123-456" now finds AB123456.

## 3. Rights per employee

**Today:** a branch manager has exactly the rights of an employee. Any employee can
refund any amount, record expenses, change Umrah prices and see every cost.

**How it works**
- The role fills in a list of rights; the admin then ticks or unticks any of them
  for one person.
- A change takes effect at once, without signing in again.
- The server enforces each right. Hiding a button is only a convenience.

| Right | Admin | Branch manager | Employee |
|---|---|---|---|
| Lower a price already partly paid, sell below cost or below the Umrah price | yes | yes | no |
| Give money back (refund, cancellation, withdrawal) | yes | yes | no |
| Record expenses | yes | yes | no |
| See the whole branch's journal (otherwise: only one's own entries) | yes | yes | no |
| See the cost of a booking | yes | yes | yes |
| See profits and Umrah costs | yes | yes | no |
| Create and change Umrah programmes | yes | yes | no |
| Export lists | yes | yes | no |
| Read the branch's activity log | yes | yes | no |
| Void a journal entry | yes | no | no |
| Delete a record without money | yes | no | no |

Always reserved to the admin: agency details, branches, staff accounts.

Everyone keeps the daily work: customers, bookings, payments received, their own
till, debts to collect, visas and rooms.

**Refund limit:** an amount per person **and per day**, so that one large refund
cannot be split into small ones. Empty means no limit. Above it the program
refuses, and a manager does it from their own account. Requests for approval inside
the program can come later if agencies ask for them.

**Export:** the button disappears and every export is logged. Someone who can read
a list can still copy it by hand.

**Screens:** Settings > Staff, a "Rights" part in the employee's form, and a
"Custom rights" mark in the list.

**Done (2026-12-21)**
- The table above is the default of each role. A person never customised follows
  their role, so a right added later reaches them; a list equal to the role's is
  stored as "the role's defaults". Admins always have every right and no limit.
- The server reads the rights from the database on every request: a change
  applies at the next click, and the app refreshes them when its tab is shown.
- Refunds: every refund passes through the money journal, which checks the right
  and the daily limit (bookings, cancellations, Umrah withdrawals and manual
  "refunds" expenses alike). The limit counts every refund written by the person
  since midnight (Algiers), voided ones excepted; two refunds at the same moment
  wait for each other, so they cannot both fit under it.
- Without "see the whole journal", the finance page, its totals, the dashboard's
  money and the report show only the person's own entries; a cheque is cleared by
  someone who sees its entry. Debts to collect stay visible to everyone.
- Costs are removed from every answer of the server for those who may not see
  them (booking cost; Umrah costs without "see profits"), and writing one is
  refused. The finance report follows "see profits", so branch managers have it.
- Discount: a booking sold below its cost, or a price lowered once money was paid;
  an Umrah traveller below the programme's price for the room, or lowered once
  paid.
- Exports: the page asks the server first; it refuses without the right and logs
  the list, the number of lines and, for a manifest, the programme.
- The database refuses an unknown right or a negative limit (migration
  `20261226000000_staff_rights`, `backend/prisma/MIGRATIONS.md`).
- Staff with "read the activity log" find it under Settings, for their branch.

## 4. Profit report

**Today:** costs are entered but never added up. The finance report shows money in
and out, not profit.

**Screen:** Finance > Profits. Choose a period and a branch, then group by service,
Umrah programme, employee or branch.

| Column | Content |
|---|---|
| Sales | Price of confirmed bookings made in the period, paid or not |
| Cost | Cost entered on those bookings; for Umrah, the programme's cost per pilgrim |
| Gross profit | Sales minus cost, and the percentage |

Below the table: operating expenses, salaries, marketing and other expenses, then
the result of the period.

**Rules**
- Payments to suppliers are shown but not deducted: the cost is already in the
  booking, and deducting both would count it twice.
- Bookings without a cost are counted and listed, because they make the profit look
  higher than it is.
- A cancelled booking counts for the fee kept. The cancellation form asks one new
  question: how much did the supplier keep?

**Limits for now:** Umrah costs are estimates per pilgrim, and the cost of a pilgrim
who withdraws is not known. Real costs per trip come in phase 2, supplier accounts
in phase 3.

**Done (2026-12-21)**
- Sales count the bookings made in the period (by day, Algiers time), whatever
  their travel date: confirmed ones at their price, paid or not; cancelled ones at
  what the agency kept (paid minus refunded, and minus what is still promised to
  the customer: [MONEY_WINDOWS.md](MONEY_WINDOWS.md)). Bookings still pending are not
  counted; a note gives their number and amount.
- Umrah: sales are the travellers' prices plus the fees kept on withdrawals; the
  cost is the programme's flight, hotel and visa costs per pilgrim, times the
  pilgrims still on the booking. A programme without costs makes its bookings
  "without cost".
- Cancelling: those who see costs are asked what the supplier kept, and it becomes
  the cancelled booking's cost (no change to the database). The form proposes the
  booking's cost, or 0 if it was still pending. Without an answer (bulk cancel, or
  staff who do not see costs), a pending booking costs 0 and a confirmed one keeps
  its cost, so the profit is never overstated. The activity log records the amount.
- Without cost: confirmed bookings with a cost of 0, counted on each line; the 50
  largest are named, with a link to complete them.
- Result = gross profit + income entered outside bookings − the agency's expenses
  (operating costs, salaries, marketing, other expenses, refunds not tied to a
  booking). Supplier payments are shown with their total, not deducted. A booking's
  own payments and refunds are already in its sales.
- Who sees it: the right "see profits", for their whole branch (not only their own
  entries). A branch manager sees the Umrah bookings their branch made, not the
  whole programme, which settles the note in decision 3. An admin picks the branch
  at the top of the page.
- Printing in Arabic or French, like the finance report. Server: `GET
  /finance/profits?from&to&groupBy`.

## 5. Complete documents

**Today:** the logo is saved but never printed, and there is no field for the
licence or the insurance.

- New fields in Settings > Agency: licence number, category (A or B) and expiry;
  insurance company, policy number and expiry.
- One header for all printed documents: logo, name, contacts, registration numbers,
  licence.
- Amounts in words on receipts, vouchers and contracts, in Arabic or French
  depending on the document's language.
- A reminder on the dashboard 60 days before the licence or the insurance expires.
- Your real support phone in the menu, instead of 0555-00-00-00.

The contract's clauses do not change here. The new contract comes in phase 2, when
we have the official Umrah model.

**Done (2026-12-22)**
- Settings > Agency has a "Licence and insurance" section: licence number,
  category (A or B) and end date; insurance company, policy number and end date.
  The database accepts only category A or B (migration
  `20261227000000_agency_licence`).
- Every printed document (booking receipt, voucher, finance report, till
  shift, profit report, Umrah list and contract) starts with the same header:
  the logo, the agency's name, contacts, registration numbers and
  "Licence no. … · Category …". The logo is sent inside the printed page, so it
  prints without a network call.
- Amounts in words, in the document's language: the amount paid on a booking
  receipt, the amount of a voucher, the price on an Umrah contract. Dinars and
  centimes; Arabic agrees with the number (ديناران، ثلاثة دنانير، أحد عشر
  دينارًا، مائتا ألف دينار), French in the traditional spelling. No new library:
  the rules and their tests are in `frontend/src/lib/i18n/` (`npm test`, now
  also run by CI).
- Dashboard: the admins see a reminder from 60 days before the licence or the
  insurance ends, red once a date has passed, until the new date is entered.
  Other staff do not see it.
- Support phone: still 0555-00-00-00 (decision 4), now in one place,
  `SUPPORT_PHONE` in `frontend/src/lib/config.ts`, and a tap-to-call link.

## 6. Password reset by email

**Today:** an admin can give an employee a new password, but nobody can help an
owner who forgot theirs.

- "Forgot password?" on the sign-in page sends a link valid for 30 minutes, once.
- The answer is the same whether the address exists or not.
- Requests are limited, and all open sessions end after the change.

**Needed:** an email service and your domain name. Until then, on your computer,
messages go to a test mailbox and nothing is really sent.

New dependency: `nodemailer`.

**Done (2026-12-22)**
- "Forgot password?" on the sign-in page opens a page that asks for the
  address. The answer is the same whether an account uses it or not, and comes
  at once: the email is prepared after the answer, so the time taken does not
  tell either. Inactive accounts get nothing.
- The email, in the account's saved language (else the page's), has a button
  and the link written out. The link works once, for 30 minutes; a new request
  replaces the older link, and so does a password changed another way (by the
  person, or by an admin from Staff).
- The link opens "New password": the password twice, then back to sign-in.
  All the person's sign-ins end, the change is written in the activity log,
  and a second email says the password was changed, with the day and time in
  Algiers, and whom to contact if it was not them. Two-step sign-in, when on,
  is still asked at the next sign-in.
- Protection: 3 requests per hour per email address, plus the general limit
  per connection (30 requests in 15 minutes). The secret is after "#" in the link, so it never reaches a server
  log, and the page removes it from the address bar at once; only its
  fingerprint (SHA-256) is stored. The site address in emails comes from
  `APP_URL`, never from the request.
- Email settings (`backend/.env.example`, `infrastructure/.env.example`):
  - On your computer: Mailpit, the test mailbox added to `docker-compose.yml`
    and `start.bat`, catches every email at http://localhost:8025. Nothing
    leaves the computer. Without `SMTP_URL`, emails are written as files in
    `backend/mail-outbox/` (the tests read them this way).
  - In production: off until `SMTP_URL`, `MAIL_FROM` and `APP_URL` are set
    (infrastructure/README.md); until then the page says to ask the agency
    admin, as before.
- Code in `backend/src/auth/password-reset/` and `backend/src/mail/`;
  `nodemailer` 10.6.4. Migration `20261229000000_password_reset`.

## 7. Two-step sign-in

- After the password, a 6-digit code from a phone app such as Google Authenticator.
  No SMS, so no cost per sign-in.
- Optional for everyone, recommended to owners, mandatory for the platform admin.
- Ten recovery codes for a lost phone; the owner can also reset it for an employee.

New dependency: a small library that draws the QR code.

**Done (2026-12-22)**
- Settings > My account has a "Two-step sign-in" section: turn it on (password,
  then the QR code or the key typed by hand, then a first code), turn it off
  (password and a code), and ten new recovery codes. The section recommends it
  to the agency admin and to anyone handling money; there is no other reminder
  (decision 6). Turning it on signs out the person's other devices.
- Sign-in: after the right password, the code step asks for the 6-digit code
  or a recovery code. Each recovery code works once; after one is used, a
  message says how many are left. The code step lasts 5 minutes.
- The platform admin cannot sign in with the password alone: the first sign-in
  sets it up, then shows the recovery codes. The migration ended the platform
  admin's open sign-ins, so this happens at the next sign-in.
- A lost phone: an agency admin turns it off for an employee from Staff (a
  badge shows who has it on); the platform admin turns it off for an agency
  admin from the agency's row in the platform pages, written in that agency's
  activity log (decision 7); for the platform admin's own account, the server
  command `reset-two-factor.js` (infrastructure/README.md). Each reset ends
  that person's sign-ins.
- Protection: 5 wrong codes per 15 minutes per account, from any address; a
  code is accepted once; the key is stored encrypted with its own secret,
  `TWO_FACTOR_KEY` (re-run `infrastructure/setup.sh` to add it to an existing
  `.env`); recovery codes are stored only as fingerprints; none of these is
  ever sent back by the API. Support acting as a user cannot change it.
- The codes follow the standard (RFC 6238), so any authenticator app works. No
  library for them: the code and its tests are in
  `backend/src/auth/two-factor/`. The QR code is drawn by `qrcode.react`
  (no dependencies). Migration `20261228000000_two_factor_sign_in`.

---

## How each piece is delivered

1. Backup of the local database before any change to its structure.
2. Automatic tests for the rules, including attempts to get around them.
3. Check in the browser, in Arabic and French, on computer and phone sizes.
4. Commit on your computer; push to GitHub only after your yes.

## Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Is the table of rights in piece 3 right for your agencies? | Yes, then adjust with the pilot agency |
| 2 | Can an employee see the cost of a booking? | Yes: they usually buy the ticket themselves |
| 3 | Can a branch manager see profits? | Yes; note that a programme's Umrah profit covers all branches |
| 4 | Support phone number to display | Yours to give; until then 0555-00-00-00 stays (`SUPPORT_PHONE` in `frontend/src/lib/config.ts`) |
| 5 | Email service and domain name | Not now. Piece 6 is ready: fill `SMTP_URL`, `MAIL_FROM` and `APP_URL` on the server to turn it on |
| 6 | How are owners pushed to turn on two-step sign-in? | Decided: a note in Settings > My account only |
| 7 | Who helps an owner who lost phone and recovery codes? | Decided: the platform admin, from the agency's row, logged |
