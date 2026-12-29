# UI audit, December 2026

Audit of every screen, 2026-12-26, at commit `20f1571`. No code was changed. It says
what we found, what is good and must stay, and proposes seven pieces of work to choose
from. Part of [PRODUCT_PLAN_2027.md](PRODUCT_PLAN_2027.md); the first audit of the code
is [AUDIT_2026-12.md](AUDIT_2026-12.md).

## 1. In short

The base is sound: pages open fast, both languages are complete, no page scrolls
sideways, and the main windows explain what they do. The problems are elsewhere:

1. **Work or money can be lost.** On a weak connection the same payment can be saved
   twice. An old form erases what a colleague has just saved. One press cancels every
   ticked booking.
2. **Some screens mislead.** On a tablet, amounts lose their first digits. A customer's
   file says nothing about an unpaid flight.
3. **Daily work takes too many steps.** On a phone, the first screen of the bookings
   page shows no booking. After a payment, the receipt has to be found in a list.
4. **Look and words change** from one page to another.

We propose to start with the first group: it protects money, and most of it is small.

## 2. How we checked

- Every page and window, in Arabic and French, on a computer (1366×768), a small laptop
  (1280×720), a tablet (820×1180, both ways) and a phone (390×844).
- Trials on a running copy: connection lost, answer lost, server stopped, two people on
  the same record, a new agency, an employee's account, the platform pages.
- Three separate reviews (daily work; forms and errors; phone, reading and words), then a
  fourth that tried to prove each finding wrong. It rejected none, corrected seven and
  added six.
- Invented customers only, in a test database.

Marks used below: **T** tried on the running application, **M** measured or seen on the
screen, **C** read in the code.

Not covered: a real phone, an iPhone, WhatsApp itself, a screen reader, and the printed
documents (phase 2, piece 8).

## 3. What we found

### A. Work or money can be lost

| # | What happens | How we know |
|---|---|---|
| A1 | **Saved twice.** The server saves, but its answer is lost on the way. The window says "could not reach the server, try again", so the employee presses again. | **T** A payment (F-2026-0124 and 0125) and an expense were recorded twice. The server also accepts the same booking with its money, and the same customer, twice. The import, the till, cancelling, and the same pilgrim in one programme are already protected. |
| A2 | **A colleague's work is erased.** Two people have the same customer or booking open. The second one to save puts all the old values back, and the page says "changes saved". | **T** A new phone, passport number, expiry date and note disappeared. A price went back from 65.000 to 50.000, and the travel date with it. **C** A passport scan added meanwhile is deleted for good. |
| A3 | **"Cancel bookings" asks nothing.** One press cancels every ticked booking, up to a whole page. Those still waiting then cost 0 (a rule of phase 1), but the old cost does not come back when they are reopened. | **T** Three bookings cancelled, no question, cost lost. |
| A4 | **A wrong payment on a booking cannot be corrected**, only "refunded". The ledger then shows money given back that never was, and an employee cannot do even that. | **T** Edit and void are both refused. |
| A5 | **Cash without an open till is counted in no till**, although the payment window says "in your open till". | **T** 7.000 received, then the till opened: it shows 0. |
| A6 | **Closing the till is one press, or Enter, and final.** A gap is not questioned, no reason can be written, a closed till cannot be printed, and the sheet to sign shows neither the counted amount nor the gap. | **T** Closed by Enter with 190.326 missing. |
| A7 | **Money promised back is written nowhere.** An employee without the refund right who cancels a paid booking can only choose "nothing given back". Umrah programmes with written terms already do this right. | **T** 30.000 received, booking cancelled, no trace that the customer must be paid. |
| A8 | **A payment can miss its booking.** When the unpaid bookings cannot be loaded, or belong to another branch, the ledger window says nothing and saves "other income". | **T** 50.000 saved; the booking still shows 0 paid. **C** Other branch. |
| A9 | **Typed text is lost without a question**: Escape, ✕, Cancel, Back. The money windows also close when you press beside them, even while they are saving. | **T** All tried. |
| A10 | **A follow-up note typed but not "added" is lost** when the customer is saved, and the page says "changes saved". | **T** 0 notes kept. |
| A11 | **What is typed in the pilgrims lists can vanish**: prices, buses, visa numbers. "185.000" is refused and the old price comes back without a word. | **T** Back to 180000, no message. |
| A12 | **Without a connection, a press on a filter leaves the application** for the browser's "no internet" page. | **T** |
| A13 | **A banned customer can buy a flight on credit**: nothing on the screen says it. Umrah refuses. | **T** |
| A14 | **One person can get two files.** The form compares only the passport and national numbers, and both are optional. Debts and notes are then split. The import already compares name, birth date and phone. | **T** Same name and phone accepted twice. |

### B. The screen can mislead

| # | What happens | How we know |
|---|---|---|
| B1 | **Amounts lose their first digits** on tablets and small laptops: the red card shows "830.907" for 3.830.907. Elsewhere they are printed over each other. | **M** Up to 106 px outside their card, between 768 and 1366 px, on the home, bookings, customers, finance and Umrah pages. |
| B2 | **Phone numbers are written backwards** in the search at the top, in Arabic: "49 37 13 0549" for 0549 13 37 49. | **M** 8 of 8. Every other page is right. |
| B3 | **"No matching bookings" when the server cannot be reached.** The number cards stay grey for ever and there is no "try again". | **T** |
| B4 | **A customer's file hides what they owe.** Flights, hotels and visas are not in it. | **T** 57.000 owed, and the file shows nothing. |
| B5 | **Everything still to collect is called a debt**: 11,0 million in red, where 0,6 million is late. | **M** |
| B6 | **Profit is not always profit.** A programme without costs shows its whole price as profit, in green. On a phone, the profit of each service is off the screen and its cost is cut. | **M** 2.630.000 "profit" with a cost of 0. The total at the top of the profits page is right. |
| B7 | **A new expense starts as "supplier payments"**, which the profit report rightly leaves out. Rent saved in a hurry makes the profit too high. | **T** |
| B8 | **A new customer starts as a man.** A woman filed as a man gets no mahram warning and can be put in a men's room. | **T** |
| B9 | **Dates.** The year "0026" is accepted, and nothing repeats the date in words. The pages write it in three ways, and on a phone the return date is cut over two lines. | **T** **M** |
| B10 | **Red says everything**: main button, chosen filter, debts, errors, booking numbers, a target reached. The field being typed in has a red frame, like a field in error. | **M** |
| B11 | **Two Arabic money words mean both directions.** «المدفوعات» is money paid out in Finance and money received in a customer's file. «استرجاع» is used for the customer and for the supplier, in the same window. | **M** |
| B12 | **Nothing says which branch is counted.** An employee sees 0 bookings because they are in another branch. On a phone and on printed reports, a manager who chose one branch can take its balance for the whole agency's. | **M** **C** |
| B13 | **The search at the top misses people and hides bookings.** «اسماء» finds nobody, «أسماء» finds 10. Only ten results are shown, customers first. | **T** |
| B14 | **The monthly target compares one employee's money with the whole agency's target**, so it stays near 0 %. When no target is set, the page uses 5.000.000. | **M** **C** |
| B15 | **Every employee can read the till gaps of all colleagues** in the till history, even without the right to see the branch's money. | **C** Phase 1 says "their own till" (decision 6). |

### C. Daily work takes too many steps

| # | What happens | How we know |
|---|---|---|
| C1 | **The first screen of a list is almost empty of records.** | **M** Phone: 0 on bookings, customers, finance and programme. Computer: 2 or 3, and 0 on the programme page. |
| C2 | **Records are tall on a phone**: 399 px for a booking, with lines that say nothing ("—", "?"). Pilgrim cards are open forms, where a wrong tap changes a record. | **M** One page of bookings takes 13 screens, the debts 31, the pilgrims of a big programme 25. |
| C3 | **After scrolling**, the column names, the search, the menu and "new" are gone. | **M** |
| C4 | **The home page starts with totals.** Who is late comes two screens down on a phone, and those lines cannot be pressed: no call, no message, no payment. | **M** 1.585 px down. |
| C5 | **After a payment, no receipt is offered.** The paid row may even leave the filtered list, with its print button. An Umrah payment has no receipt button on the programme's page. | **T** |
| C6 | **No "new customer" inside the booking window.** The name typed there creates no file, so the customer stays unknown. | **T** 10 presses with a file, 6 without: the short way is the wrong one. |
| C7 | **Enter in the customer search sends the unfinished form** instead of taking the first name. | **T** Three red messages. |
| C8 | **Amounts typed the way the application writes them are refused**: "20.000", "20 000", «٢٠٠٠٠». | **T** |
| C9 | **A child's file cannot be saved without a phone number.** | **T** |
| C10 | **Forms do not mark what is required**, and a grey button does not say why it is grey. | **C** |
| C11 | **A search result opens a filtered list**, not the record. In a programme, the bookings have no search. | **T** |
| C12 | **The debts window** has no search, does not say who was already reminded, and does not show who leaves today without paying. | **M** |
| C13 | **No customer can be called with one press.** In the customers list, the phone icon opens WhatsApp. | **C** |
| C14 | **The manager's evening.** Sales by employee exist in the profits page, for dates typed by hand. What each one collected is nowhere. | **C** |
| C15 | **The day before departure**: seven documents, each with its own window and language question. About 30 presses, and 7 print windows left open. | **C** Counted in the code. |
| C16 | **A new family of four** is typed by hand from four passports, and the expiry dates are not asked for. The import reads passport photos, but it needs a right and is not linked to the booking. | **C** |
| C17 | **On a tablet**, the menu keeps a third of the width and the search box is 58 px wide. In French, the action buttons of three tables are cut or hidden at 1180 px. | **M** |
| C18 | **On a phone**, icons have no name, cancel and delete sit in the same place, and the last tabs are out of sight: "my account" in Settings, "follow-up" in the customer form. | **M** 0 % visible. |
| C19 | **A new agency** meets zeros and "no matching…" without any filter. Nothing says where to start. | **T** |

### D. Look and words

- Much of the text in the lists is 12 px. Phone and passport numbers, copied all day, are the
  thinnest.
- Names and icons differ between the menu and the pages («العملاء» and
  «إدارة علاقات العملاء (CRM)»). The till, the supplier and the customer each have two names in
  Arabic, the national number five.
- The agency settings are one form of seven sections, 5 screens long.
- Sign-out is one press, without a question, next to the search. The bin of a quick task
  deletes at once.
- Sign-in: no logo, no "show password", an empty password box that looks filled, and "too many
  attempts" does not say how long to wait.
- "(F2)" is written on phones; "Excel" and "إكسل" are both used; some French labels take four
  lines.
- The QR code on the badge preview has no text for screen readers.
- Platform page: 69 agencies without a search, and the action buttons are cut at 1366 px.
- First visit on a phone, simulated once: about 5 seconds on 3G, 18 on a very weak connection.
  After that most files stay on the phone.

## 4. What is good and stays

- Pages open in 0,3 to 1,8 seconds here. No error in the browser on any page.
- Lists become cards on narrow screens; no page scrolls sideways.
- Arabic and French are both complete, plurals included.
- The payment window fills the right amount in one press: all that is left, what is late, or
  the next instalment.
- Cancelling one booking, and withdrawing from an Umrah, explain what happens to the money
  before you confirm.
- Rights that are missing are explained in words, with who can give them.
- The import never adds people twice after a lost answer: it is the model for the payments.
- The agency settings save only what was changed: they are the model for the other forms.
- Umrah follow-up: the states are written in words, many pilgrims are changed at once, and one
  press opens the incomplete files.
- Late is red, soon is orange, later is grey, always with the word and the date: this is the
  colour rule to copy everywhere.

The logo, the red, the font and the cards stay. This is not a new design: it is the same
application with less in the way.

## 5. What we propose

Seven pieces, in this order. Each one is built, tested, shown and committed before the next,
as in phase 2.

| # | Piece | Closes | Size | Database change |
|---|---|---|---|---|
| 1 | Nothing lost, nothing counted twice | A1–A13, B3, B7, B8, B15, C7–C10 | large, in 3 steps | yes, small |
| 2 | What the screen shows is right | B1, B2, B5, B6, B9–B12, B14, C17 | medium | no |
| 3 | The customer at the centre | A14, B4, B13, C5, C6, C11, C13 | large, in 2 steps | no |
| 4 | "Today" | C4, C12, C14 | medium | small |
| 5 | Lists on the phone | C1–C3, C18 | large | no |
| 6 | The programme page | C1, C11, C15, C16 | large | no |
| 7 | Look, words and the first day | C19, D | medium | no |

### Piece 1: nothing lost, nothing counted twice

**Step A: saved once, and never over a colleague.** No decision needed. *Built on 2026-12-27: [SAVING.md](SAVING.md).*
- Each window carries its own key. If the same save arrives twice, the server answers with
  the first result instead of recording it again.
- When no answer comes, the window says "we are not sure it was saved", and pressing again
  is safe.
- Edit windows read the latest copy when they open and send only what was changed. If a
  colleague changed the same field meanwhile, the page says who and when, and keeps what
  you typed.

**Step B: the money windows.** Decisions 1 to 6. *Built on 2026-12-27: [MONEY_WINDOWS.md](MONEY_WINDOWS.md).*
- No till open: the payment window says so and offers "open my till", in agencies that use
  the till.
- Closing the till: expected, counted and gap on one screen, a question and a reason when
  there is a gap, then one sheet with all of it. Closed tills can be printed again.
- "Cancel bookings" asks first, with the number and the total. The cost comes back when a
  booking is reopened.
- A payment typed by mistake can be cancelled with a reason. The line stays, crossed out.
- Money promised to a customer is written on the booking until a manager gives it back.
- The ledger waits for the list of unpaid bookings and offers "try again". It names the other
  branch when the booking is there. An expense starts without a category.
- A banned customer is announced before the sale.

**Step C: what is typed is never lost.** No decision needed. *Built on 2026-12-27: [FORMS.md](FORMS.md).*
- A question before closing a form that holds text, whichever way it is closed. Back closes
  the window, not the page.
- Money windows no longer close when you press beside them.
- A note left in its box is saved too. A refused price stays in its field, in red, with the
  reason.
- "20.000", "20 000" and Arabic digits are accepted, and the amount is written in full under
  the field. The date is written in words, and years outside 1900–2100 are refused.
- Man or woman starts empty. The phone is optional for a child. Required fields are marked.
- Filters work without waiting for the server. A list that cannot be read says so, keeps the
  last data and offers "try again".

### Piece 2: what the screen shows is right

**Step A: the screen itself.** No decision needed. *Built on 2026-12-28: [SCREENS.md](SCREENS.md).*

- Amounts always fit their card, on every width.
- On tablets the menu folds, the search box is readable and no button is hidden.
- Phone numbers in the right order, dates never cut, one format: day/month/year.
- Red only for the main button, the page you are on, and real alarms. The field being typed
  in gets a dark frame.

**Step B: the meaning of the money.** Decision 8. *Built on 2026-12-28: [SCREENS.md](SCREENS.md), part 4.*

- "Still to collect" in grey, "late" in red, late first.
- Four fixed words: money in, money out, given back to a customer, given back by a supplier.
- "Enter the costs first" instead of a false profit. Profits, and the totals by payment
  method, readable on a phone.
- The branch is written above the lists and on the printed reports. The target shows only
  where it means something.

### Piece 3: the customer at the centre

![Customer file, today and proposed](ui-audit/3-computer-customer.webp)

**Step A: a page for each customer**, with its own address. *Built on 2026-12-28:
[CUSTOMER_PAGE.md](CUSTOMER_PAGE.md).* At the top: what they owe and
until when, a passport that ends, and four buttons (collect, new booking, call, WhatsApp).
Below: every booking of every kind, every payment with its receipt, the notes. The search at
the top opens it, accepts «اسماء» for «أسماء», and keeps places for bookings. A new file that
looks like an existing one is announced.

**Step B: from the sale to the receipt.** *Built on 2026-12-28: [MONEY_WINDOWS.md](MONEY_WINDOWS.md), part 3.* "New customer" inside the booking window, with the
small form Umrah already has. After each payment: "Saved", with print, WhatsApp and close.
The payment window lists the earlier payments, each with its receipt, also for Umrah.

### Piece 4: "Today"

![Home page on a phone, today and proposed](ui-audit/2-phone-home.webp)

*Built on 2026-12-28: [TODAY.md](TODAY.md).*

- Who to call: late, and due within 7 days, with call, WhatsApp, collect, and "reminded on
  26/12 by Amine".
- Who leaves today or tomorrow and has not paid. Who travels within 7 days.
- Groups with missing papers, passports that end, my tasks.
- The four most common entries at the top. The totals come after.
- For the manager, "the day": sold, collected, given back and till gap, for each employee.

This brings forward item 7 of phase 3.

### Piece 5: lists on the phone

![Bookings on a phone, today and proposed](ui-audit/1-phone-bookings.webp)

- One record, two lines: who and how much is left, then what and when. The rest opens with a
  press.
- Filters behind one button. The search stays at the top.
- A bar at the bottom: Today, Bookings, +, Umrah, Customers.
- Buttons with words. Cancel and delete last, in a menu.
- On the computer: lower rows, and column names that stay in view.

*Built on 2026-12-28 in three steps (bookings; the other lists; the computer): `PHONE_LISTS.md`.*

### Piece 6: the programme page

![Programme page, today and proposed](ui-audit/4-computer-programme.webp)

- The top takes two lines, the tabs stay in view, and each tab has its own address.
- A search and a "late" filter in the bookings tab.
- On a phone a pilgrim is plain text with what is missing. A press opens one sheet to change
  it.
- "Departure pack": tick the lists, choose the language once, print them together.
- The next departure first. A family entered from its passport photos.

*Step A (the top, the tabs, their addresses, the search) built on 2026-12-29: [PROGRAMME_PAGE.md](PROGRAMME_PAGE.md). Steps B (a pilgrim on a phone), C (the departure pack) and D (the next departure first, a family from its passport photos) built the same day.*

### Piece 7: look, words and the first day

- The same names and icons in the menu and the pages. About 15 words fixed once for all.
- Main text at least 14 px, phone and passport numbers easier to read.
- Settings in sections. A user menu for the language and sign-out. Shorter French labels.
- Sign-in with the logo, "show password" and how long to wait.
- First steps for a new agency: logo, branch, employees, first customer, first booking.
  Empty lists offer to add the first one.
- Platform page: search, and buttons that fit.

*Step A (names, words, text sizes, the user menu), step B (settings in
parts, sign-in, the platform page) and step C (first steps, empty lists) built on 2026-12-29: [WORDS_AND_LOOK.md](WORDS_AND_LOOK.md).*

## 6. In numbers

| | Today | After |
|---|---|---|
| The same payment sent twice | 2 entries | 1 |
| A colleague's changes erased by an old form | yes | no |
| Bookings on the first screen of a phone | 0 | 8 |
| Bookings of a programme on the first screen of a computer | 0 | 8 |
| One page of 25 bookings on a phone | 13 screens | about 3 |
| "How much do I still owe?" | 3 presses, in the form that records money | 1 press |
| New customer, flight, first payment, receipt | 10 presses, name typed twice | about 7, typed once |
| Umrah instalment and its receipt | 7 to 9 presses | about 5 |
| Late payments on the phone's home page | 1.585 px down | first block |
| Amounts outside their card | up to 106 px | 0 |

"Today" was measured or counted. "After" comes from the drawings (8 bookings); the rest is an
estimate, to check at the end of each piece.

## 7. Not proposed

- A new look, a dark theme, animations: a lot of work for little value now.
- Home pages or columns that each user arranges.
- An application for the app stores. The site on the phone comes first.
- Automatic WhatsApp messages: they stay in phase 5.

## 8. Decisions needed

None is needed for step A of piece 1. The first six are for step B: *all six decided as proposed on 2026-12-27.*

1. **Who may cancel a payment typed by mistake?** We propose: the person who typed it, while
   their till is still open; after that, a manager. Always with a reason.
2. **Cash without an open till: warn or refuse?** We propose to warn, and to let each agency
   choose to refuse.
3. **A gap when the till is closed: is a reason compulsory?** We propose yes.
4. **A banned customer in an ordinary booking: warn or refuse?** We propose to warn, and that
   only a manager may go on.
5. **May a branch receive money for a booking of another branch?** We propose yes, with the
   name of both branches on the entry.
6. **May employees see the till history of their colleagues?** We propose no: only managers,
   as phase 1 says.
7. **The bar at the bottom of the phone:** are Today, Bookings, Umrah and Customers the right
   four? (piece 5) *Confirmed on 2026-12-28.*
8. **The Arabic money words** need someone from the trade: «المقبوضات», «المصروفات»,
   «إرجاع المال للعميل», «ما أعاده المورد». (piece 2) *Confirmed on 2026-12-28.*
