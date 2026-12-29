# The customer's page

Step A of piece 3 of the interface audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md), findings A14, B4, B13, C5, C11 and
C13). Since 2026-12-28 every customer has a page with its own address, `/customers/<id>`, which answers "how much do I
still owe?" at once.

## 1. What is on it

- **At the top:** name, phone, a warning when the passport is over or ends within six months, and four buttons: collect
  (only while something is owed), new booking (with the customer already chosen), call, WhatsApp.
- **Four figures:** what is left to pay with its late part, since when it is late or the next date, what is paid, and the
  total of the bookings.
- **Bookings of every kind,** Umrah too: what is still owed first, the most urgent on top, then the rest, newest first.
  Each unpaid one has its own payment button and WhatsApp reminder.
- **Payments,** each with its receipt. Then trips, notes, passport, contact, family, health and scans.

"Collect" opens the payment window at once when one booking is owed. With several, it asks which one.

The old window with the same file stays in two places only, where leaving would interrupt the work: the import of a list,
and a pilgrim's documents. It has no money in it, and a link to the page.

## 2. Who sees what

- **What a customer owes is known in every branch,** because any branch may receive the money (decided on 2026-12-27).
  So the figures and the list of bookings cover the whole agency. A booking of another branch shows the branch's name and
  no link.
- **Payments follow the journal's rule.** Staff read the lines of their own branch's bookings, of Umrah, and those they
  recorded. The page says how many others there are, so the lines and the figures never seem to disagree.
- A booking moved to another customer takes its payments along.
- Costs and profits are never on this page.

`GET /finance/customers/:id` gives all of it. It uses the same calculation as "still to collect" (`balances` in
`finance-reports.service.ts`), so the two cannot differ. A cancelled booking owes nothing: the fee that was kept counts in
the total and in what is paid, and money promised back is shown apart.

## 3. Search

The rule is in `backend/src/common/search-text.ts`, with a copy in `frontend/src/lib/search-text.ts` for the search at the
top of every page. **Change both together.**

- «اسماء» finds «أسماء», «فاطمه» finds «فاطمة», and accents and capitals do not matter. Words may come in any order.
- A phone is found with or without spaces or +213.
- At the top, each kind of result keeps its places (12 in all), so many customers never hide a booking. When there are
  more, the list says so.
- A customer found opens their page.

The database cannot compare names this way, so a search in the customers list reads the names, phones and numbers of the
whole agency, then only the page asked for. That is what the search at the top already did.

**Known limit.** The search boxes of the bookings and finance pages still compare letter by letter. A booking found at
the top opens the bookings list on its number, and one of an Umrah programme opens the programme.

## 4. A new file that looks like an existing one

A passport or national number already on file is still refused. While a new file is typed, the form also points out a
customer with the same name, however it is spelled, unless the birth date or the phone tells them apart. Staff open that
file, or press "another person", which shows the next look-alike if there is one. Nothing is refused, because two people can share a name. The rule is the one the import of
lists already used (`same-person.ts`). It is in the customers page and in the small form of an Umrah booking.

## 5. Calling

A phone number calls when it is pressed, and WhatsApp has its own button: in the lists of customers, bookings, Umrah
bookings and "still to collect". The customer's name there opens their page (`CustomerLink`, `PhoneLink`).
