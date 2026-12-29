# Elnouzalaa: product plan 2027

Draft for discussion, 2026-12-20. Phase 1 is built, all seven pieces (see
[PHASE_1_CONTROL.md](PHASE_1_CONTROL.md)); phase 2 is detailed in
[PHASE_2_UMRAH.md](PHASE_2_UMRAH.md), not built. It follows the
section-by-section review of the platform and a study of Manasek
(https://mskapp.app), an Algerian platform for Umrah and Hajj agencies.

What we know about Manasek comes from its public website and the public demo of
its booking site (https://omrabooking.app). We have not used the product, and its
published screenshots are blurred. "Not mentioned" means "not on their website",
not "missing from their product".

## 1. Position

Manasek is a specialist: Umrah and Hajj from the passport to the return. An
agency also sells tickets, visas, hotels, ferries and tours, owes money to
suppliers and must issue invoices. Their website does not mention any of that.

So the aim is:

1. **Be good enough on Umrah** that an agency does not need a second program.
2. **Be better on everything else**: travel files, suppliers, real profit,
   invoices, customer follow-up.

Copying every Manasek feature is not the aim.

## 2. Comparison

### They have it, we do not

| Subject | What Manasek offers | Where it goes in our plan |
|---|---|---|
| Passport reader | Photo or PDF of the passport fills the form, with check digits verified; Arabic name suggested | Phase 2 |
| Bulk import | ZIP of passports, photos and vaccination certificates; Excel; ONPO XML; their old desktop program | Phase 2 (Excel and ZIP) |
| Duplicates | The same passport or national number is refused twice | Phase 1 |
| Seasons | Work in one season at a time; compare 2 to 4 seasons | Phase 2, comparison in phase 5 |
| Groups | Separate flight, visa, bus and tent groups; seats controlled per flight; up to 3 stops | Phase 2 |
| Prices | Adult, child, infant; every room type from single to shared; paid options | Phase 2 |
| Mahram | Linked to the real person, used when rooms are assigned | Phase 2 |
| Pilgrim file | Father, grandfather and profession, commune, vaccination certificate; passport under renewal | Phase 2 |
| Rooms | Makkah and Madinah separately, drag and drop, automatic and respecting the mahram | Phase 2 |
| Follow-up lists | ONPO, Nusuk, visa, insurance, incomplete files | Phase 2 |
| Print centre | Contract, card, badges, luggage and Zamzam labels, airport slip, for a whole group at once | Phase 2 |
| Airline files | APIS, SRDOCS, flyadeal manifest in Excel | Phase 2 |
| Visa files | Read from a ZIP or the agency's mailbox and matched by passport number | Phase 2 (ZIP), phase 5 (mailbox) |
| Cash and bank | Several cash boxes, transfers, bank journal, full life of a cheque | Phase 3 |
| Sub-agencies | Own login that sees only its own pilgrims; balance, age of debts | Phase 3 |
| Rights | View, add, edit, delete, print, for each section | Phase 1 |
| Receipts | Amount in words, QR code | Phase 1 (words), phase 2 (QR) |
| Nusuk and ONPO | Sends the pilgrims through a browser extension with the agency's own accounts | Phase 5, after checks |
| Booking website | Agency's own site for customers, and a portal with special prices for partner agencies | Phase 5 |
| Support | Tickets and live chat inside the program | Phase 5 |
| Hajj version | Quotas, tents, sacrifice, ONPO card and contract | Later (see section 5) |

### Both have it

Payer who pays for several pilgrims, instalment payments with receipts, cheques,
refusal to oversell seats, staff accounts, Arabic and French, Umrah contract and
traveller list.

### We have it, their website does not mention it

- General bookings managed by staff: flight, hotel, visa, transport.
- Cash shift opened and closed by each employee, with the expected amount.
- Cancellation fees and refunds linked to the cash journal.
- Log of what each employee did.
- Customer tags, blacklist, passports expiring within six months.
- Debt reminder on WhatsApp.

### Neither (their website does not mention it): our chance to lead

- Invoices, quotes, VAT and stamp duty.
- Supplier accounts, in dinars, euros and riyals.
- Real profit per trip, service and employee.
- Follow-up of customer requests until the sale.
- Visa files for other countries: checklist, appointment, result.
- Automatic reminders.

## 3. What the official text requires

ONPO rulebook for Hajj agencies, season 1448/2027:
https://onpo.dz/wp-content/uploads/2026/07/دفتر-شروط-تنظيم-الحج-للوكالات-لموسم-1448هـ-2027م-.pdf

It covers **Hajj only**. The Umrah rulebook for 1448 is still to be obtained. The
two are probably close, but that is an assumption.

| Article | Requirement | Effect on the product |
|---|---|---|
| 6, 7 | IATA accreditation, 5 years of activity, 3 Umrah seasons, 5 permanent staff | Few agencies can organise Hajj |
| 10 | Agencies are scored, among others on the number of Umrah pilgrims over three seasons | A "licence file" report would be useful |
| 18 | No partnership and no subcontracting for Hajj | Sub-agencies concern Umrah only |
| 23 | Five people at most per room | Add the quintuple room |
| 24 | Prices displayed and published on the portal; pilgrims, tickets and rooms entered on the portal | Our data must be easy to export |
| 26 | Nusuk Masar data identical to the portal's | One clean file per pilgrim |
| 27 | Signed travel contract, one copy to the pilgrim; hotels, class, distance, dates, room, meals, flights, extras | Our current contract lacks several of these |
| 35 | General report within 15 days of the last return | End-of-season report |
| Annex | Model contract and model pilgrim card (photo, passport, guide, phones, blood type, hotels) | Follow these models |

## 4. Updated phases

The screens were audited on 2026-12-26: [UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md) proposes
seven pieces of work, not started. Its piece 4 would bring forward item 7 of phase 3.

### Phase 1: control (short)

Detailed plan: [PHASE_1_CONTROL.md](PHASE_1_CONTROL.md).

1. Rights per section, plus: see costs and profit, limit for discounts and refunds.
2. A paid booking can no longer be deleted, only cancelled.
3. The same passport or national number is refused twice in one agency.
4. Profit report from the costs already entered.
5. Password reset by email; two-step sign-in for owners.
6. Logo, licence number and insurance on documents; amount in words on receipts.

### Phase 2: complete Umrah (moved up from phase 4)

Detailed plan: [PHASE_2_UMRAH.md](PHASE_2_UMRAH.md).

In this order, each piece usable alone:

1. **Passport reader**, one by one and then a ZIP; import of customers from Excel.
2. **Offer**: seasons, single and quintuple rooms, child with or without a bed,
   infant, hotels with distance and nights, programme day by day, what is
   included, deposit, balance date, cancellation steps.
3. **Flights and guides**: outbound and return with stops, seats per flight,
   guide's numbers in Makkah and Madinah.
4. **Pilgrim file**: mahram linked to a person, the extra identity fields,
   vaccination, missing documents.
5. **Follow-up**: ONPO, Nusuk, insurance and visa steps with dates; visa PDFs
   matched by passport number.
6. **Instalments** with due dates and WhatsApp reminder.
7. **Rooms**: Makkah and Madinah separately, automatic proposal that respects the
   mahram, then corrected by hand.
8. **Print centre**: contract and card on the official models, badges, labels,
   room lists, airline files.

### Phase 3: the whole agency

1. Travel file: several services, named travellers, quote then confirmation,
   ticket numbers and issue deadlines.
2. New services: ferry, insurance, organised tour.
3. Visa files for every country.
4. Suppliers and their balances, with euros and riyals.
5. Several cash boxes, bank accounts, transfers, cheque deposited or refused.
6. Sub-agencies: own login, special prices, balance and age of debts.
7. "To do today" list on the dashboard.

### Phase 4: invoices

Quotes, invoices, credit notes, VAT, stamp duty, customer company accounts,
export for the accountant. Needs an accountant's answers first.

### Phase 5: connections and growth

1. Agency's own booking site and portal for partner agencies.
2. Online card payment.
3. Automatic WhatsApp messages.
4. Nusuk and ONPO sending.
5. Season comparison, licence file report.
6. Subscriptions and billing of the platform itself, support tickets.

## 5. Not now

- **Hajj version**: few agencies qualify (articles 6 and 7), and rights,
  quotas and tents are a separate piece of work. Build it when a licensed agency
  asks for it.
- **Dozens of list layouts and site themes**: a lot of upkeep for little value.
- **Selling tickets directly to the public**: a different business.

## 6. Risks

- **Nusuk and ONPO sending.** We found no public technical interface and no rule
  on outside programs. A change on their sites would break the tool, and the
  agency's account is at stake. Ask for a written answer first, then test with a
  licensed agency. Until then: one clean file per pilgrim, ready to export.
- **Passport images are personal data.** Read them on our own server; do not send
  them to a foreign service.
- **Arabic names** are not in the passport's machine-readable lines. The program
  can only suggest them; staff must confirm.

## 7. Open questions

1. Pilot agency: which one, and what does it sell most?
2. Does it use Manasek or Excel today, and what does it dislike about it?
3. Umrah 1448 rulebook and one blank Umrah contract: can we get them? The rulebook
   is given only to agencies with an account on https://bawabetelomra.dz.
4. Does it work with sub-agencies?
5. Accountant for the questions on VAT, stamp duty and the 2027 software rules.
6. Should employees see costs and profit? Refund limit without approval?
