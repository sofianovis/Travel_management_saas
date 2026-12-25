# Phase 2: complete Umrah

Detailed plan, 2026-12-22. Piece 1 is started: one passport can be read from the
customer form (step B), and a whole group can be imported from photos or Excel
(step C). The reading is tested on invented passports only; real photos are still to
be tested. Its step D is not started. Piece 2 is built: travellers and prices
(step A), season, hotels and daily programme (step B), payment terms and
cancellation steps (step C), then the offer sheet and the contract (step D). It is
tested on invented programmes only, and the contract's wording still has to be
compared with a real Umrah contract. Piece 3 is built for the flights; the guides are
set aside for now. Piece 4 is built: papers and identity (step A), mahram (step B),
missing documents (step C). Piece 5 is started: the four steps of each pilgrim
(step A), many pilgrims at once and copy buttons (step B). Piece 6 is built: the
payment dates of Umrah bookings (step A), then late and due-soon payments for every
kind of booking (step B). Piece 7 is built: rooms for each hotel, arranged by hand
(step A), then the automatic proposal and drag and drop (step B). Piece 8 is started:
the "Print" tab and the pilgrims' badges (step A), the labels for luggage and Zamzam
(step B), then the lists for the hotels, the buses, the airport and incomplete files
(step C).
Part of [PRODUCT_PLAN_2027.md](PRODUCT_PLAN_2027.md); phase 1 is in
[PHASE_1_CONTROL.md](PHASE_1_CONTROL.md).

**Goal:** an agency runs an Umrah group from the passport to the return without a
second program and without Excel.

Eight pieces, each built, tested, shown and committed before the next one.

| # | Piece | Size | Database change | Can start now? |
|---|---|---|---|---|
| 1 | Passport reader and imports | large | small | yes, best with real passport photos |
| 2 | The offer | large | yes | yes |
| 3 | Flights and guides | medium | yes | yes |
| 4 | Pilgrim file | medium | yes | yes |
| 5 | Follow-up and visas | medium | yes | visa part needs a sample visa |
| 6 | Instalments | medium | yes | yes |
| 7 | Rooms by city | large | yes | yes |
| 8 | Print centre | large | small | contract, card and airline file need the models |

The order follows what each piece needs: rooms (7) use the hotels of 2 and the
mahram of 4; the print centre (8) uses everything before it.

**Calendar:** Ramadan 1448 starts around 8 February 2027. Pieces 1 and 2 are the
most useful before it, and each works without the others.

---

## 1. Passport reader and imports

**Before:** every customer was typed by hand. A passport scan could be attached, but
nothing was read from it. There was no import.

**Step A: test first.** We try the reader on 20 to 30 real passport photos before
building any screen, and I show you how many are read correctly. If the result is
poor, we decide together whether to go on.
Why: the free reading models we found publish no result on real phone photos. The
test also compares sizes, because today the app shrinks a passport photo to 1600
pixels before sending it, which may be too small to read well.

**Result on invented passports (2026-12-22):**

| Test | Result |
|---|---|
| 60 photos used to adjust the reader | 59 entirely right; the other is washed out, nothing read |
| 50 new photos, never seen before | 50 entirely right |
| 25 of them at 1000 pixels, the other 25 at 800 | all right |
| 6 other pictures (letter, ticket, identity card, cut passport...) | none taken for a passport |
| Wrong value accepted by its check digit | none |
| 25 photos on the production system (Alpine), network cut off | all right, 1.8 s each, about 190 MB |

The photos were tilted, blurred, dark, turned or partly lit by a flash. They are still
drawings: no real paper, holograms, fingers or worn pages. **This proves the method,
not the quality on real passports.** The test on real photos is ready in
`scratch/passport-trial/`, a folder git ignores (see its README.txt). It runs the
application's own reader and shows only counts on screen; names and numbers stay in
a page on the computer.

**Decision (2026-12-22):** no real photos for now, so step B was built without them.
If real passports turn out harder, the reading part (`backend/src/passports/`) is
reworked; the screen stays.

What it settled: 1600 pixels are enough here, so the upload does not change for now;
the model trained on the passport typeface is needed, because the general one
misread every name.

**Step B: one passport (done 2026-12-22)**
- In the customer form, "Read the passport": take a photo or choose one.
- It fills: Latin first and last name, passport number, nationality, birth date,
  sex and expiry date.
- The passport's own check digits verify the number and the two dates. A field that
  fails is left empty and marked "to type". The names have no check digit, so they
  are marked "to compare", beside the photo turned upright.
- On a saved customer, nothing already filled is overwritten: a different value is
  shown with a "Replace" button.
- Not in the lines the machine reads, so still typed: Arabic name, place of birth,
  issue date.
- Nothing is saved until staff confirm. The photo is attached to the file.
- A passport already known offers to open the existing customer (phase 1, piece 2).
- An expired passport is announced at once.
- Photos only at first. A PDF scan can still be attached, as today, but is not read:
  the reading library does not open PDFs.

Result with the application's reader, on the 50 new invented photos:

| Test | Result |
|---|---|
| Everything filled and right | 48 |
| Names left empty, with a warning | 2 |
| Wrong value filled in | none |
| Time per photo | 0.6 to 0.7 s on this computer |

What it taught us: a flash on the first line can hide letters of a name, and nothing
in the passport reveals it. So when that line is not complete, the names are left
empty instead of guessed. A line that looks complete can still hold a wrong letter:
**staff must always compare the names with the photo.**

**Step C: many at once (done 2026-12-22)**

A new page, "Import a list", opened from the customers page. The ZIP and the Excel
file are opened in the browser; the server receives ordinary photos and lines, with
the same checks as the form.

*Passport photos*
- A ZIP, or several photos chosen together (useful on a phone). 100 at most.
- Each photo is read, then shown upright beside its values. **Staff confirm each one
  after comparing; a photo that nobody compared cannot be saved.** A correction asks
  for a new comparison.
- A photo that cannot be read can be typed by hand. Files that are not photos (PDF)
  are named, not ignored in silence.

*Excel list*
- `.xlsx`, and `.csv` because our own export is a CSV. An old `.xls` is refused, with
  what to do. 1000 people at most.
- The columns are recognised from their titles in Arabic, French or English, also
  under a title line; staff correct them with an example of each column in view.
- Dates are read day first, never month first. What is not certain is never guessed:
  a year alone, a date that does not exist, an unknown word stay on the line with
  what the file said.
- **Excel keeps only 15 digits of a number.** An 18-digit NIN typed as a number has
  lost its end: it is refused, with the reason. A passport that may have lost its
  first zeros is shown for a decision.

*Both*
- A passport or NIN already in the agency: the line is set aside, with a link to the
  file. Someone who looks like a customer (same name, same birth date, often a
  renewed passport): staff decide.
- The same person twice in the list: one line is kept.
- Lines that are ready can be saved while others wait. A refused line stays on the
  page with the reason.
- If the connection drops during the save, the page asks the server again and finds
  who was already saved: nobody is added twice.
- **No Arabic name?** The Latin name takes its place, so the customer can be booked at
  once. The page says how many lines are in this case.
- Leaving the page with unsaved lines asks first. The browser's own "back" button is
  the exception: it cannot be held.

| Test (invented data) | Result |
|---|---|
| ZIP of 10 photos | read in about 11 s |
| List of 230 people | checked in under 1 s, saved in 4 s |
| The same list a second time | 230 set aside, none added |
| Answer lost in the middle of the save | everyone found again, none added twice |

**Step D: Arabic name suggested** from names your own agency has already entered.
Always to be confirmed. Never taken from another agency.

**Privacy:** passports are read on our own server and sent to no outside service.
Real passports are never put in the code or its tests, which use invented ones.

**Right:** a new "Import lists" right, for admins and branch managers. A branch
manager whose rights were already chosen one by one does not get it by itself: the
admin ticks it in the staff settings. Reading one passport is open to everyone who
creates customers.

**Technical choice:** `tesseract.js` (Apache-2.0) with a model trained on the
passport typeface; `sharp` (Apache-2.0) to prepare the photo; the check digits are our
own code, a few lines; `fflate` (MIT) for the ZIP; `read-excel-file` (MIT) for Excel. The reading runs apart from the rest of the API,
one photo at a time, so it does not slow other users. It needs no internet access
(checked in step A).

## 2. The offer

**Today:** a programme has three room prices, one hotel name per city and one cost
per pilgrim. A baby counts as a seat and a bed. When someone withdraws, staff type
the refund by hand.

**New**
- **Season:** proposed from the departure date (1448), can be corrected. The list
  shows one season at a time and remembers the choice.
- **Rooms:** single and five-person rooms are added.
- **Travellers:** adult, child with a bed, child without a bed, infant. The program
  proposes the kind from the age on the return date. The agency sets the age limit
  of a child (12 by default).

| Kind | Seat | Bed | Price |
|---|---|---|---|
| Adult | yes | yes | by room type |
| Child with a bed | yes | yes | own price |
| Child without a bed | yes | no | own price |
| Infant (under 2) | no | no | own price |

- **Hotels:** for each city, the hotel, arrival date, nights, distance to the Haram
  and meals. Three stays or more are possible.
- **Programme day by day,** and what is included or not.
- **Payment terms:** deposit, date the balance is due.
- **Cancellation steps:** for example "less than 15 days before: 50 % kept". On a
  withdrawal the program proposes the refund; someone with the refund right can
  change it.
- **Costs:** the hotel cost is entered by room type, and an infant has its own flight
  cost. The profit report uses them.
- **Offer sheet:** one page with prices, hotels and programme, to display in the
  agency or send on WhatsApp.
- The contract prints all of this.

**Existing programmes** keep their prices, hotels and bookings. Everyone already
registered becomes an adult; staff correct the children.

**Built in four steps:**

| Step | Content | State |
|---|---|---|
| A | Travellers and prices: rooms, kinds, seats, beds, costs | done 2026-12-23 |
| B | Season, hotel stays, programme day by day, what is included | done 2026-12-23 |
| C | Payment terms and cancellation steps | done 2026-12-23 |
| D | Offer sheet and contract | done 2026-12-23 |

**Step A: travellers and prices (done 2026-12-23)**
- **The kind is proposed from the age on the return date,** and staff can change it.
  A child is first proposed with a bed. Without a birth date the person is proposed
  as an adult; choosing a child or infant shows that the date is missing.
- **An infant already two years old on the departure date is refused.** One who turns
  two during the trip is accepted, with a warning that the airline may ask for a seat.
- **A full programme still accepts infants,** from the programme's own page.
- **A child's price is the same in every room type.** An adult's follows the room.
- **Changing the kind or the room of someone already registered keeps the agreed
  price.** The programme's price is shown, and one click takes it.
- **A discount is measured from the price for the person's real age.** Registering an
  adult as an infant to lower the price therefore counts as a discount.
- **Rooms:** only people with a bed count in a room. A child without a bed or an
  infant can still be given a room number, to appear with the family.
- **Costs:** flight and visa per person, and the hotel per person for each room type.
  A child costs the adult flight; only an infant has its own. A child without a bed
  and an infant have no hotel cost. When a pilgrim's room type has no hotel cost while
  others do, the profit report marks the booking as having no cost.
- **Existing programmes:** the single hotel cost was copied to the four, three and
  two-person rooms, so their profit did not change.
- The kind also appears in the pilgrim list, the rooms, the contract, the Excel file
  and the customer's trips.

Checked on an invented family of six (two adults, two children, two infants): 4 seats
of 5, price 740 000 DA, cost 770 000 DA, as calculated by hand.

**Step B: season, hotels and daily programme (done 2026-12-23)**
- **A season has the number of its Hijri year** and opens on 14 Dhu al-Hijjah of the
  year before, just after the Hajj, as Saudi Arabia does: season 1448 opened on
  31 May 2026. So a trip in June 2026 is in season 1448, not 1447. A programme
  without a date is proposed in today's season.
- **The list shows one season,** and the four figures above it follow. The choice is
  remembered on that browser. The current season is not stored, so the page moves to
  the next one by itself. Saving a programme in another season shows that season.
- **Up to 10 stays,** in the order of the trip: Makkah, Madinah, Jeddah or another
  city with its name. The hotel is typed freely, with the known hotels suggested. The
  distance to the Haram is asked only in Makkah and Madinah.
- **Arrival dates can be calculated** from the departure and the nights. The program
  refuses a stay before the departure, one that overlaps the next, or one that ends
  after the return. Nights without a hotel are accepted (night flights): a line
  compares the hotel nights with the nights of the trip.
- **Daily programme:** one box per day of the trip, with its date. Empty days are not
  shown. If the trip is shortened, the text of the extra days is kept and marked
  "after the return".
- **Included and not included:** one item per line. The usual ones are added with one
  click, in the language of the page.
- **The contract and the traveller list print each hotel** with its dates and nights.
  The daily programme and the services are printed in step D.
- **Existing programmes:** their Makkah and Madinah hotels became their first two
  stays, and their season was filled from the departure date.

Checked on an invented trip of 14 nights with three hotels, in Arabic and French, on
computer and phone sizes.

**Step C: payment terms and cancellation steps (done 2026-12-23)**
- **Terms of a programme** (tab "Offer"): the deposit per pilgrim, how many days before
  the departure the balance is due, and what the agency keeps from a withdrawal, step
  by step. Each amount is a percentage or a fixed sum. The step closest to the
  departure applies.
- **The agency writes its usual terms once,** in the settings. A new programme starts
  with them. A button fills in an example to correct; it is not a legal model.
- **Two rules are chosen by the agency's owner** in the settings:

| Rule | Choices | At first |
|---|---|---|
| A cancellation percentage is taken from | the trip's price, or what was paid | the price |
| Paid less than the fee: is the rest claimed? | while others travel on the booking, always, or never | while others travel |

- **A booking keeps the terms and the two rules of the day it was made.** Changing the
  programme does not change them. A booking made before the programme had terms
  follows those written later.
- **Deposit:** the booking window shows it. An employee cannot save with less; an admin
  or a branch manager can, and the activity log says so. This is a new right that the
  admin can give or remove per person.
- **Balance date:** shown in the bookings list, in red once it has passed, and in the
  WhatsApp message. Someone who books after that date owes the balance the same day.
- **Withdrawal:** the program shows the step that applies, what is kept, and what goes
  back or is added to the bill. Only someone with the refund right can choose another
  amount; the activity log keeps the difference with the terms.
- **Money still to give back stays visible on the booking** when an employee without
  the refund right records the withdrawal, when a cheque has not cleared, or when the
  manager chooses "give the money back later". The payment window then proposes that
  amount. It counts neither as a fee nor as profit. If the cheque bounces, nothing is
  to be given back any more.
- **Existing programmes and bookings have no terms.** Withdrawals work as before until
  someone writes them.

Checked on invented terms (deposit 30 %, then 10, 30, 50 and 100 % kept), in Arabic
and French, on computer and phone sizes, as an admin and as an employee. **The real
terms of an agency are still to be tested.**

**Step D: offer sheet and contract (done 2026-12-23)**
- **Offer sheet** (tab "Offer", for every employee): one A4 page with the prices,
  hotels, daily programme, services, deposit and balance date. A long programme is
  printed smaller to stay on one page, and takes two pages only when the text would
  become too small to read. What the agency has not written is left out.
- **Picture for WhatsApp:** the same content, narrower, so it can be read on a phone.
  A phone opens its share menu; a computer saves the picture. No outside service is
  used.
- **Two contracts, as staff prefer** (decision 3d): one for a pilgrim, from the pilgrim
  list, with their own price and deposit; or one for the whole booking, from the
  bookings list, with everyone on it, the total, what was paid and what is left. The
  payer signs the second one.
- **The contract now has** the pilgrim's sex, place of birth, passport dates, address and
  phone; the agency's insurance; each hotel with its distance and meals; the daily
  programme; what is included or not; the deposit; the balance date; the cancellation
  steps; and the date of signature.
- **It prints the terms the booking was made with,** not the programme's of today.
- **One cancellation rule only** (decision 3e): with cancellation steps, the general text
  of the settings is not printed. Without them it is. With neither, one standard
  sentence says that the real costs are deducted.
- **The standard clauses follow the official Hajj contract,** shortened: how long the
  contract lasts, duties of the pilgrim and of the agency, personal data, disputes.
  The Hajj model sends disputes to ONPO's committee first; ours only says "amicably,
  then the courts", because we do not know the rule for the Umrah.
- **Still missing compared with the Hajj model:** the hotel's class and address, and
  the travel insurance. (A relative to call came with piece 4.)
- **Every printed document** now keeps its margins on all its pages.

Checked on invented programmes (short, normal, and 15 days written in full), in Arabic
and French, on computer and phone sizes, as an admin and as an employee, and with a
booking where someone had withdrawn. **Not checked:** on paper, on a real phone, and in
Safari (iPhone).

## 3. Flights and guides

**Today:** the airline's name, one departure and one return. No flight number, no
stop, and one guide name without a phone number.

- Outbound and return, each with up to three stops: airline, flight number, airports,
  times.
- Seats on the flight; registration stops when they are sold.
- Several guides, each with an Algerian and a Saudi number and the city covered.
- A guide who travels with the group takes a seat and a bed at no price, appears on
  the airline list, and is not counted as a sale.

**Kept simple:** two different flights are two programmes (decision 4).

**Built in two steps:**

| Step | Content | State |
|---|---|---|
| A | Flights: stops, times, shared seats, on screen and on paper | done 2026-12-23 |
| B | Guides: several, their numbers, their city, a travelling guide's seat and bed | set aside 2026-12-24, on your word |

**What step A does:**

- **A flight is entered once,** on its own page (Umrah programmes → Flights) or from the
  programme's form, with up to three stops each way. Airlines and airports are
  suggested from the platform's list, and others can be typed.
- **Several programmes can travel on it** (decision 4a). They take its dates, times and
  airports, and follow it when the airline changes something.
- **Its seats are counted together.** The last ones cannot be sold twice, even by two
  people at the same second. An infant takes none. Left empty, seats are not counted.
- **When a new date no longer suits a hotel,** the change is saved and the programmes to
  check are named. Refusing it would only hide what the airline decided.
- **A programme can still do without a flight:** its dates and airline are typed, as
  before. Existing programmes were not changed.
- **A flight in use cannot be deleted,** nor have fewer seats than those already sold.
- **On paper:** the contract, the passenger list and the offer sheet show each plane
  with its number, airports and times.
- **In the activity log:** every change to a flight, with what it was before.

Entering and changing flights needs the right to manage Umrah programmes; deleting one
needs the right to delete. Everyone sees them.

Checked with invented flights (direct, one stop, full, past), in Arabic and French, on
computer and phone sizes, as an admin and as an employee. **Not checked:** on paper, on
a real phone, and in Safari (iPhone).

## 4. Pilgrim file

**Before this piece:** the mahram was free text, and nobody saw who had an incomplete file.

- **Mahram** linked to a real person on the same trip, with the relationship.
- **More identity fields:** father, grandfather, profession, commune.
- **Vaccination** against meningitis (ACWY): date, end of validity and the certificate.
- **Passport being renewed:** a mark, with the date expected.
- **Missing documents:** each pilgrim shows what is missing: passport number and
  scan, passport valid 6 months, photo, vaccination, signed contract. The agency
  chooses which ones it asks for.
- The programme shows "32 complete, 8 incomplete", and one click lists the 8.
- It warns and never blocks: staff often register someone before the papers arrive.

**Built in three steps:**

| Step | Content | State |
|---|---|---|
| A | Papers and identity: family names, a relative to call, vaccine, passport being renewed | done 2026-12-24 |
| B | Mahram: a person on the same trip, and the agency's rule for the warning | done 2026-12-24 |
| C | Missing documents: the agency's list, "32 complete, 8 incomplete" | done 2026-12-24 |

**The vaccine rule,** from the Saudi Public Health Authority's document for the 1447
season, read in full on 2026-12-24 (link at the end). To be checked again for 1448:

- everyone needs it, from every country. The document gives no minimum age; the "age of
  one" written here before came from a page about the Hajj;
- a conjugate vaccine is accepted for 5 years, a polysaccharide one for 3. When the
  certificate does not say which, 3;
- it is given at least 10 days before arrival;
- the certificate itself is only asked of 26 countries, and Algeria is not one of them;
- a proof of COVID-19 vaccination is asked of people over 65, pregnant women and the
  chronically ill. Not followed for now (decision 5a).

**What step A does:**

- **A "Pilgrim file" tab** on the customer form: father and grandfather in Arabic and in
  Latin letters, profession, a relative to call during the trip, the vaccine, and what was
  there before (mahram, blood group, health). Everything in it is optional.
- **The vaccine's last day is worked out** from its date and kind. The certificate is kept
  with the photo and the passport scan, as private as they are.
- **A passport being renewed** is marked, with the day the new one is expected. When another
  number is typed, the form asks whether the new passport has arrived: correcting a digit
  must not remove the mark by itself.
- **On the programme's list of pilgrims,** under the passport: a new passport expected (in
  red if it comes after the departure), and a vaccine too old or too recent on the day
  the group lands. A missing date says nothing yet: that is step C.
- **The contract** prints the relative to call, the profession and the commune.
- **Excel:** these columns are found in a list being imported and added to both exports.
  The kind of vaccine and the renewal mark are not read from a list.

Checked with invented people, in Arabic and French, on computer and phone sizes. **Not
checked:** on paper, on a real phone, and in Safari (iPhone).

**What step B does:**

- **The mahram is chosen on the trip,** not on the customer's file: a woman may travel with
  her husband this year and her son the next. Staff pick someone registered on the same
  programme, even in another booking, and say what he is to her.
- **It proposes, staff confirm.** The name already typed on the customer's file, the family
  links, or the only man of the booking fill the form; nothing is linked by itself. The
  typed name stays visible under the pilgrim until a person is chosen.
- **A minor needs a responsible adult,** man or woman. A minor is under 19 on the day of
  departure, the Algerian age of majority (Civil Code, article 40).
- **The rule is the agency's** (Settings, Umrah): warn for women and minors, for minors
  only, or never. Every agency starts with the first. It never blocks a booking.
- **The list** shows who has nobody, with a button that lists only them.
- **When the mahram withdraws,** the withdrawal window names those who depended on him
  before it is confirmed, the list then shows them in red whatever the rule, and the
  activity log keeps their names.
- **The sex of a customer** decides who needs a mahram. The short form of a new booking now
  asks for it, and a file without one says "not recorded" instead of showing "male".
- The mahram is printed on the contract and the passenger list, and added to the Excel file.

Checked with invented people, in Arabic and French, on computer and phone sizes. **Not
checked:** on paper, on a real phone, and in Safari (iPhone).

**Known limit:** there is no "not needed for this person". A woman who travels in a group
of women keeps her warning, or the agency chooses "minors only".

**What step C does:**

- **The agency chooses the documents** (Settings, Umrah). Six are asked for at the start:
  passport number, passport scan, passport valid 6 months, photo, vaccine and signed
  contract. Two are off at the start: the vaccination certificate, which Saudi Arabia does
  not ask of travellers from Algeria, and the parents' authorisation. With nothing ticked,
  files are not followed at all.
- **Under each passport,** the list names what is missing, or says that the file is
  complete. A click opens the pilgrim's file: every document, why one does not count, and a
  button that opens the customer form on the right tab.
- **Under the seats of the programme,** "complete files: 32, incomplete: 8". One click lists
  the incomplete ones. The Excel file has a column of missing documents.
- **The signed contract is a tick** (decision 5d), for one pilgrim or the whole booking. The
  app keeps who ticked it and when, and the activity log too. When a price, a kind or a room
  type changes afterwards, a notice says that the signed contract is out of date and
  offers to remove the tick; it does not remove it by itself.
- **The parents' authorisation** (decision 5e), when the agency turns it on, is asked only
  for a minor who travels without the father or the mother.
- **It never blocks:** people are often registered before their papers arrive.

**Choices made while building it,** to correct if an agency disagrees:

- a passport scan older than the passport's issue date does not count: it shows the
  previous passport. The same goes for a certificate older than the vaccine;
- a passport being renewed makes its number, scan and validity incomplete;
- the vaccine counts when its date suits the trip, with or without the certificate;
- once a programme is completed, its files are not followed any more.

Checked with invented people, in Arabic and French, on computer and phone sizes. **Not
checked:** on a real phone, and in Safari (iPhone).

## 5. Follow-up and visas

**Before this piece:** one visa status, changed pilgrim by pilgrim, with no date and no name.

- Four steps per pilgrim: ONPO, insurance, Nusuk, visa. Each keeps its date, who did
  it and its number.
- **Many at once:** tick 30 pilgrims and change their step together.
- A table shows who is waiting at each step.
- **Visa files:** drop a ZIP or several PDFs. The program finds the passport number in
  each, proposes the pilgrim, and staff confirm. Unmatched files are listed.
- A copy button on each field, for typing on the ONPO and Nusuk sites. Sending to
  them automatically stays in phase 5.

**Needed:** two or three real visa PDFs. If the visa is a picture and not text,
matching needs the reader of piece 1.

**Built in three steps:**

| Step | Content | State |
|---|---|---|
| A | ONPO, insurance, Nusuk and visa for each pilgrim: state, number, date and name | done 2026-12-24 |
| B | Many pilgrims at once, and copy buttons for the ONPO and Nusuk sites | done 2026-12-24 |
| C | Visa files matched by passport number | waits for sample visas |

**What the sources say,** read on 2026-12-24 (links at the end). None is an official text
listing what an agency does for each pilgrim, so the four steps are ours, to be confirmed
by the pilot agency (decision 6):

- the hotels must be recorded on Nusuk Masar before a visa is issued (Gulf News, June 2025);
- since the end of October 2025, a visa is cancelled when the pilgrim does not enter within
  30 days of its issue (Saudi Gazette and Gulf News, from Al Arabiya). The ministry's own
  text was not found;
- the Umrah visa is requested online. Two secondary sites also mention a consulate as a
  possible route, without saying whether passports are sent there. "Sent" covers both;
- the health insurance is generally included with the visa (a travel site only).

**What step A does:**

- **A "Follow-up" tab** on each programme. All steps side by side show who is missing what;
  one step alone lets staff type its numbers and dates down the whole group. Each step says
  how many people are still waiting.
- **The same four states for every step:** to do, sent, done, refused (decision 6a). A new
  state is dated today; staff can correct the day, never to a day in the future. The last
  person who changed it is shown, and the activity log keeps every change of state.
- **The agency chooses its steps** (Settings, Umrah; decision 6b). All four are on at the
  start; with none, the tab is not shown.
- **A visa issued too early** is marked in orange: more than 30 days before the day the
  group lands (decision 6c). The tab also gives the first day a visa should be issued. It
  never blocks anything.
- **The visa left the list of pilgrims** for this tab, which gives that list more room. Its
  number is still printed on the passenger list, and its state shown on the customer's file.
- **Excel** has the state, number and date of each step followed.

Visas recorded before were converted: "at the embassy" became sent, "ready" and "delivered"
became done, "refused" stayed refused. "Passport received" became to do, because it was
about the passport. Their dates and names are empty: nobody had recorded them.

**What step B does:**

- **Ticks** on every pilgrim of the tab, or on all those shown. A bar stays at the bottom of
  the window with the number ticked. A search keeps the ticks, and the bar says how many are
  out of sight; another step or filter starts again without ticks.
- **One change for all of them:** the state, the day if it is not today, and one number for
  everyone when they share it, such as a group insurance. Each visa has its own number, so
  none is offered there.
- **It says what will be lost before it is done:** steps already done that would go back,
  with a button to leave them out, and the dates and numbers it would replace.
- **"Copy the details"** opens a pilgrim's file as a list where one click copies a value, and
  marks those already copied. Then the next pilgrim, without closing. In the view of one
  step, its state and number can be filled in there too.
- First and family names are apart, in Arabic and in Latin letters. The mahram chosen on the
  programme is there with their passport number.

**What we do not know:** which details the ONPO and Nusuk sites ask for, and how they want
dates and phone numbers. Their forms are behind a login and no public guide was found on
2026-12-24. So everything on the file can be copied, dates in both forms (15/03/1975 and
1975-03-15) and phone numbers with and without +213. The pilot agency can tell us what to
keep.

Steps A and B were checked with invented people, in Arabic and French, on computer and phone
sizes. A change for 300 people takes under a second on this computer. **Not checked:** on a
real phone, in Safari (iPhone), and by pasting into the real sites.

## 6. Instalments

**Before this piece:** a customer could pay in several times, but no date was planned
between the deposit and the balance.

- When booking: deposit, then dates and amounts, proposed from the offer's terms.
- Payments settle the oldest instalment first. A change of price adjusts the last one.
- "Due this week" and "Late" on the dashboard and in the debts list.
- The WhatsApp reminder names the amount and the date. Staff press send; automatic
  sending stays in phase 5.
- The schedule is printed on the contract and the receipt.

**Built in two steps,** because flights, hotels and visas get a date too (decision 7b):

| Step | Content | State |
|---|---|---|
| A | Umrah: payments proposed when booking, changed later, on the list, in the WhatsApp message and on the contract | done 2026-12-24 |
| B | A "pay before" date on the other bookings; late and due soon in the debts list, on the dashboard, in reminders and on receipts | done 2026-12-24 |

**What step A does:**

- **On the programme's terms:** how many payments follow the deposit, 1 to 12 (decision 7).
  It is also on the offer sheet. Bookings already made keep their terms.
- **When booking,** the rest is shared into equal parts, one a month, the last one on the
  balance date. A part of the deposit that is missing is due the same day. Staff can change
  the number, the dates and the amounts; the last payment always takes the rest, so nobody
  adds up.
- **Afterwards,** "Payment dates" in the bookings list changes what is left to pay. What was
  paid keeps its date.
- **Who may:** everyone, up to the balance date (or the departure when the terms give none).
  Later than that needs the new right "accept a payment after the last day", which admins
  and branch managers have (decision 7a). The activity log keeps the old and new dates.
- **The bookings list** says what is late and since when, and what comes next. The payment
  window offers that amount in one click, and the WhatsApp message names it with its date.
- **The contract** of a booking prints every date and amount. The contract of one pilgrim out
  of several gives only the last day to pay: the dates belong to the whole booking.

**Choices made while building it,** to correct if an agency disagrees:

- amounts are proposed in whole thousands of dinars; the last payment takes the difference;
- no payment is proposed in the week after the booking. When time is short, there are fewer
  payments than the programme says;
- a payment is late from the day after its date;
- a cheque counts as paid until the bank refuses it, as everywhere else in the app;
- when the departure moves, the last payment follows the new balance date, unless a manager
  accepted another day. Payments planned after the new date are brought back to it;
- when a pilgrim withdraws, the last payments are reduced first;
- bookings made before this piece follow their terms: the deposit on the day of booking, the
  rest on the balance date. They can therefore show as late at once.

**What step B does:**

- **On flights, hotels, visas and transport:** one "pay before" date, asked only while
  something is left to pay. Left empty, the last day is the travel date (decision 7c). This
  also covers the bookings already recorded. With neither date, a booking is never late.
- **Who may:** everyone, up to the travel date; later needs the same right as for Umrah
  (decision 7d). The activity log keeps the old and new dates.
- **The debts list** shows, for every booking, what is late and what comes next. It filters
  on "late" and "within 7 days", with the number of bookings and the amount for each. The
  payment window offers the amount due in one click.
- **The dashboard** has a "payments to follow" panel: how much is late, how much is due
  within 7 days, and who to call first. Each figure opens the debts list on that filter.
- **The WhatsApp reminders,** from the debts list and from the bookings list, name the amount
  and the date.
- **Receipts:** the booking receipt prints what is left and the last day. The receipt of a
  payment prints what is left on the booking, date by date, as it stands when printed.
- **The Excel file** of the bookings has a column with the last day to pay.

**Choices made while building it,** to correct if an agency disagrees:

- the debts list puts the oldest date first, no longer the largest amount. "Main debts" on
  the dashboard still goes by amount;
- "due soon" is today and the next 7 days;
- a booking with several dates can be both late and due soon; each group counts only its part;
- an Umrah programme without a balance date asks for everything by the departure day;
- a late booking can be corrected without touching its date: only a new date is checked.

Both steps were checked with invented bookings, in Arabic and French, on computer and phone
sizes. **Not checked:** on a real phone, in Safari (iPhone), and on real paper.

## 7. Rooms by city

**Before this piece:** one room number for the whole trip, although Makkah and Madinah
are two hotels. The program checked the type and the number of beds only: nothing warned
when two strangers, a man and a woman, were put in the same room.

- Rooms are arranged for each hotel stay. One arrangement can be copied to the next.
- **Automatic proposal:**
  1. each person gets the type of room they paid for;
  2. a family or a booking stays together when it fills a room of that type;
  3. the others: men with men, women with women, in as few rooms as possible;
  4. empty beds are listed.
- Staff then correct: drag and drop on a computer, "Move to" on a phone.
- A room mixing a man and a woman who are not on the same booking or linked as
  mahram is shown in red.
- Room numbers can come later, when the hotel gives them.

Someone whose sex is not filled in is listed first: they cannot be placed.

**Built in two steps:**

| Step | Content | State |
|---|---|---|
| A | Rooms for each hotel, arranged by hand on a computer or a phone; warnings; the copy from one hotel to the next | done 2026-12-24 |
| B | The automatic proposal, and drag and drop on a computer | done 2026-12-24 |

**What step A does:**

- **The "Rooms" tab** shows one hotel at a time, with how many people have a room in it.
  A programme without a hotel says so, and offers to add them.
- **Those without a room** are listed by booking, with their sex, a child's age and the type
  they paid for. Tick one person, several, or a whole booking, then choose a new room or one
  with enough beds. The rooms with their own family come first, those with a warning last.
- **A room** has a provisional number until the hotel gives its own, and its type can change
  as long as everyone still has a bed. Someone can be moved or taken out at any time.
- **Red:** a grown man and a grown woman who are not on the same booking, not linked as
  mahram and not in the same family file. It is checked pair by pair.
- **Orange:** someone who paid for another type of room, or whose sex is not on file.
  One button shows only the rooms to check. Nothing is refused for these.
- **Refused:** more people than beds, a grown person without a sex on file, the same hotel
  number twice, and removing a hotel while people have a room in it.
- **Copy:** the rooms and the people of another hotel, without its numbers. When it replaces
  rooms, or when all rooms are deleted, the program asks first and the activity log keeps it.
- **Elsewhere:** the list of pilgrims shows each person's rooms, the printed list gives the
  hotels' numbers, and the Excel file has one column per hotel.
- Room numbers typed before this step were kept, in every hotel of their programme.

**What step B does:**

- **"Propose the rooms"** finds a room for everyone who has none, and moves nobody. It fills
  the free beds of the rooms already there first, then adds rooms.
- **Everyone gets the type they paid for.** People who are linked and fill a room of that type
  stay together: first the same family file, then the mahram, then the booking.
- **The others** go men with men and women with women, in as few rooms as possible. A group
  stays whole unless splitting it saves a room.
- **Small children** (under the agency's child age) are never separated from the parent: boys go
  with the father, girls and babies with the mother, or with the only parent travelling.
  The parent is the person chosen as the child's mahram, then the same family file, then an
  adult of the booking who is old enough.
- **Left without a room,** and shown as such: an adult whose sex is not on file, a child without
  a parent on the trip, or whose parent has no bed left for them.
- **"Propose everything again"** removes the hotel's rooms, with the numbers it gave, and places
  everyone anew. The program asks first, and the activity log keeps it.
- **With the mouse:** drag a person to another room, to the list of those without a room, or to
  a new room in the bar at the bottom. If they are ticked, all those ticked go together. The
  rooms with enough beds are outlined: blue, orange for another type of room than paid, red for
  a man and a woman who are not together. The others are greyed out.
- **On a phone** the window "Choose the room" stays as it was, for the keyboard too.

**Choices made while building it,** to correct if an agency disagrees:

- everyone on the staff may arrange the rooms, as before;
- ages are counted on the day of return, as for prices;
- infants and children without a bed take a place in a room, not a bed;
- a child who starts to need a bed leaves the rooms that are full, and waits for another;
- the proposal adds nobody to a room shared by men and women, unless their own people
  complete it;
- an adult is taken for a parent from 16 years older than the child.

## 8. Print centre

**Today:** the traveller list, and one contract at a time (a pilgrim's or a booking's).

- One page to print for one pilgrim, a selection or the whole group.
- **Contract and pilgrim card** on the official models, in Arabic or French.
- **Badge** with photo, hotels and guides' numbers, and a QR code that calls the guide.
  The code holds nothing about the pilgrim.
- **Labels** for luggage and Zamzam, on ordinary A4 label sheets.
- **Lists:** rooms for each hotel, buses, airport, incomplete files.
- **Airline file:** names, passports, birth dates and expiry dates in Excel.

**Needed:** the official contract and card models, and the Excel file one of your
airlines asks for. We found no public model from flyadeal.

**Built in four steps:**

| Step | Content | State |
|---|---|---|
| A | The "Print" tab and the badges, in two sizes | done 2026-12-24 |
| B | Labels for luggage and Zamzam, on three sizes of sheet | done 2026-12-25 |
| C | Lists: rooms for each hotel, buses, airport, incomplete files | done 2026-12-25 |
| D | Contract and card on the official models, airline file | waits for the models |

**What step A does:**

- **The "Print" tab** of a programme: choose the size, the photos, then the whole group or
  some people (search by name, passport or booking). It says how many A4 pages come out and
  shows the first badge.
- **Two sizes:** large, 10.5 × 14.8 cm, 4 per page; small, 8.6 × 5.4 cm (a bank card), 10 per
  page. Dotted lines show where to cut.
- **On the badge:** the agency with its logo and phone, the programme, the bus, the photo, the
  name in Arabic and Latin letters, the guide with their two numbers, up to three hotels, and
  "If I am lost, please call my guide" in Arabic and English.
- **The QR code** calls the guide's Saudi number, or the Algerian one when there is no other. It
  holds nothing else.
- **The guide's two phone numbers** are typed in the programme, beside the name.
- **Phones:** Algerian numbers are printed with +213, or nobody could call them from there.
- **Before printing,** the tab says what is missing: the guide's phone (no QR code), the hotels,
  a fourth hotel that does not fit, the people without a photo (an empty frame is printed, to
  stick one in) or without a Latin name. Nothing is refused.
- **If photos cannot be read,** the program says how many before it prints.

**Choices made while building it,** to correct if an agency disagrees:

- everyone on the staff may print badges, as for the list of pilgrims;
- with "men only", someone whose sex is not on file is printed without a photo;
- a hotel the group comes back to is written once;
- a photo that is not in the shape of an identity photo is cut to it, from the middle.

**What step B does:**

- **In the same tab,** staff first choose what to print: badges, luggage labels or Zamzam labels.
- **Three sheets,** the usual ones in shops: 4 per page (10.5 × 14.8 cm), 8 per page
  (10.5 × 7.4 cm), 24 per page (7 × 3.7 cm). On plain paper, dotted lines show where to cut.
- **1 to 5 labels per pilgrim:** the tab proposes 2 for luggage, on 8 per page, and 1 for Zamzam,
  on 24 per page.
- **A sheet already started** can be used: staff type how many stickers are gone, counted from
  the top left, and their places stay empty.
- **On a luggage label:** the name in Arabic and Latin letters, the bus, up to three hotels with a
  box for the room, the guide's phone, the agency with its logo and phone, the programme.
- **The room box** holds the number the hotel gave, if it is typed in the "Rooms" tab. If not, it
  is empty, to write in by hand.
- **On a Zamzam label:** "Zamzam water" in Arabic and Latin letters, the name, the bus, the agency
  and its phone.
- **Phones have their country code,** the guide's too: a suitcase can also be found in Algiers or
  on the way.
- **Before printing,** the tab says what is missing, as for the badges.

**Choices made while building it,** to correct if an agency disagrees:

- a name is written as large as its length allows; a very long one takes two lines;
- there is no logo on the smallest label, it would take the place of the hotels;
- a very long hotel name is cut at its end, never a phone number.

**What step C does:**

- **In the same tab,** a second row of buttons: four lists, each for the whole group. They print in
  Arabic or French, with the agency's header and the day and time of printing, since a list
  changes until the departure.
- **Rooms for each hotel,** for the reception: the hotel, the dates, the meals, how many rooms of
  each type, then who sleeps in each room. All the hotels, each on a new page, or one of them.
  Staff choose whether the passport number and the nationality are printed. A room is never cut
  between two pages; an unknown room number is left empty, to write in by hand; those without a
  room are at the end.
- **Buses,** for the guide: each bus on a new page, with the passengers, their phone and six empty
  columns for the roll calls. Without a phone of their own, the number is that of the person who
  booked, with the name. Those without a bus have a page apart; if no bus is typed, there is one
  list.
- **Airport,** for the day of departure: the flight, then the families together with a box
  "Present", the passport and the visa number.
- **Incomplete files,** for the agency: for each booking, the papers missing or unsuitable, the
  steps not finished, the mahram missing, what is left to pay and since when it is late. Only
  what the agency follows in its settings is counted. When nothing is missing, the tab says so.
- **Before printing,** the tab says who has no room, bus, phone, passport or visa number, and
  shows the top of the first page.

**Choices made while building it,** to correct if an agency disagrees:

- on the airport and incomplete lists, each family is under the name and phone of the person who
  booked, to call those who are late;
- everyone on the staff may print the four lists, the amounts left to pay included: they already
  see them on the programme's page;
- for a finished programme, the incomplete files only count what is left to pay;
- a booking of more than 8 people may be cut between two pages, a smaller one never is.

**To check on paper:** the sizes, with the print window left at 100 %, on a real sheet of
stickers for the labels, and the QR code with a real phone. They were checked on the PDF and by
reading the code back on screen.

---

## Left out of this phase

- Paid extras (room with a view, extra luggage). The price can already be changed for
  one person. The comparison table of the product plan put them in phase 2.
- Import from ONPO's XML or from an old desktop program: we have no example file.
- Several flights in one programme (decision 4).
- Phase 3: sub-agencies, suppliers in riyals. Phase 5: sending to Nusuk and ONPO,
  visas read from a mailbox, comparing seasons.

## What we know of the official rules

- **The 1448 Umrah rulebook is not public.** ONPO gives it only to agencies with an
  account on the Umrah portal (https://bawabetelomra.dz). Registration closed on
  30 July 2026, so it has to come from a licensed agency.
- ONPO's public page on Umrah asks for a passport valid 6 months, a signed contract,
  vaccinations and a pilgrim badge. It says nothing on the mahram, rooms, insurance
  or the content of the contract, and it still refers to season 1447.
- **Mahram:** ONPO's two Hajj rulebooks for agencies (1447 and 1448) say nothing about the
  mahram, women or minors. A travel site says that for the Hajj of 1447 a woman under 45
  needed one and an older one could register alone. That is one secondary source, about the
  Hajj only, so it is not built in (decision 5c).
- **A child leaving Algeria without the parents** needs their authorisation, even with a
  brother or sister, according to two news and visa sites. To be confirmed, so it is an
  option of step C, off at the start (decision 5e).
- So pieces 2, 4 and 8 follow the Hajj rulebook where it fits (contract content, five
  people at most per room). That is our assumption until we read the Umrah one.
- **Personal data:** passports and health details fall under the Algerian law on
  personal data (18-07). Ask a lawyer whether the platform and its agencies must
  declare them before going online.

Sources, read on 2026-12-22: https://onpo.dz/?p=7253,
https://onpo.dz/?page_id=3061, https://onpo.dz/?page_id=3073. Read on 2026-12-24, for the
vaccines of the 1447 season (no edition for 1448 was found):
https://www.moh.gov.sa/en/HealthAwareness/Pilgrims-Health/Documents/Health-Regulations-Umrah-EN.pdf
For the mahram and minors, also on 2026-12-24: the two Hajj rulebooks,
https://onpo.dz/wp-content/uploads/2026/07/دفتر-شروط-تنظيم-الحج-للوكالات-لموسم-1448هـ-2027م-.pdf and
https://onpo.dz/my_local_site/wp-content/uploads/2025/11/دفتر-شروط-تنظيم-نشاط-الحج-للموسم-1447هـ-2026م.pdf;
secondary: https://rahhal.wego.com/blog/,
https://www.algerie360.com/autorisation-parentale-algerie-enfant-mineur/ and
https://www.visa-algerie.com/voyage-enfants-en-algerie-la-police-des-frontieres-rappelle-les-conditions
For the steps and the visa, on 2026-12-24 (press and travel sites, no official text):
https://gulfnews.com/world/gulf/saudi/no-umrah-visa-without-approved-hotel-booking-on-nusuk-masar-1.500163540,
https://saudigazette.com.sa/article/656156,
https://gulfnews.com/world/gulf/saudi/saudi-arabia-announces-new-amendments-to-umrah-visa-rules-1.500328262,
https://www.algerie360.com/omra-2026-2027-agences-agreees-arnaques/ and the Umrah page of
https://rahhal.wego.com/blog/ (the two that mention a consulate).

## How each piece is delivered

As in phase 1: backup before a change to the database, automatic tests, a check in
the browser in Arabic and French on computer and phone sizes, a commit on your
computer, and a push only after your yes.

## Decisions needed

| # | Question | Recommendation | Before piece |
|---|---|---|---|
| 1 | Who may import a list? | Admins and branch managers | 1 |
| 2 | Does an infant take a seat, and a child without a bed a bed? | **Decided 2026-12-22:** no and no, as in the table of piece 2 | 2 |
| 3 | Is the hotel cost known per person, for each room type? | **Decided 2026-12-22:** yes, per person | 2 |
| 3a | A cancellation percentage: of the price or of what was paid? | **Decided 2026-12-23:** each agency chooses in its settings | 2 |
| 3b | One of a family withdraws after paying less than the fee: is the rest claimed? | **Decided 2026-12-23:** each agency chooses in its settings | 2 |
| 3c | A customer pays less than the deposit? | **Decided 2026-12-23:** only an admin or a branch manager may accept | 2 |
| 3d | One contract per pilgrim, or one per booking? | **Decided 2026-12-23:** both, staff choose | 2 |
| 3e | Cancellation steps and a general cancellation text: which one is printed? | **Decided 2026-12-23:** only the steps | 2 |
| 3f | Which payment terms on the offer sheet? | **Decided 2026-12-23:** the deposit and the balance date | 2 |
| 4 | Can one programme have two different flights? | **Decided 2026-12-23:** no, make two programmes. Add it when an agency asks | 3 |
| 4a | Can several programmes travel on the same flight? | **Decided 2026-12-23:** yes, and they share its seats | 3 |
| 5 | A woman or a minor without a mahram: warn or refuse? | **Decided 2026-12-24:** never refuse; each agency chooses in its settings whether to be warned for women and minors, for minors only, or never. We found no written rule | 4 |
| 5c | Another choice, "women under 45 and minors"? | Ask the pilot agency which rule it follows for the Umrah | 4 |
| 5a | Follow the proof of COVID-19 vaccination too? | **Decided 2026-12-24:** not for now | 4 |
| 5b | Father's and grandfather's names in which alphabet? | **Decided 2026-12-24:** Arabic and Latin, both optional | 4 |
| 5d | How does the app know a contract is signed? | **Decided 2026-12-24:** staff tick it; the app keeps who and when, the paper stays in the agency's folder | 4 |
| 5e | Follow the parents' authorisation for a child without father or mother? | **Decided 2026-12-24:** an option of the settings, off at the start | 4 |
| 6 | Which steps does an agency really follow for each pilgrim, and in which order? | Ask the pilot agency. Until then: ONPO, insurance, Nusuk, visa | 5 |
| 6a | Which states does a step have? | **Decided 2026-12-24:** the same four for all: to do, sent, done, refused | 5 |
| 6b | Which steps are followed at the start? | **Decided 2026-12-24:** all four, and each agency turns off those it does not follow | 5 |
| 6c | Warn when a visa will be older than 30 days on arrival? | **Decided 2026-12-24:** yes, a warning only | 5 |
| 7 | How are the dates between the deposit and the balance proposed? | **Decided 2026-12-24:** the programme says how many payments, one a month until the balance date; staff can change them | 6 |
| 7a | Who may change the dates of a booking? | **Decided 2026-12-24:** everyone, up to the balance date; later needs a manager | 6 |
| 7b | Payment dates for Umrah only? | **Decided 2026-12-24:** for all bookings; one "pay before" date for flights, hotels and visas | 6 |
| 7c | No "pay before" date: when is a booking late? | **Decided 2026-12-24:** after the travel date (or hotel arrival); never when it has neither | 6 |
| 7d | May an employee let a customer pay after the trip? | **Decided 2026-12-24:** no, a manager only, as for Umrah | 6 |
| 7e | A husband and wife who each paid a bed in a room for four, alone: together or apart? | **Decided 2026-12-24:** always apart. A family stays together only when it fills a room of the type it paid for | 7 |
| 7f | May someone sleep in another type of room than the one paid for? | **Decided 2026-12-24:** yes, with an orange warning. The price does not change, and the automatic proposal follows what was paid | 7 |
| 7g | Until what age may a boy stay in a women's room? | **Decided 2026-12-24:** the agency's child age in the settings, 12 at the start | 7 |
| 7h | May the proposal split a group of friends or sisters to fill the rooms? | **Decided 2026-12-24:** yes, only when it saves a room. A small child is never separated from the parent | 7 |
| 7i | When the parents are in two rooms, who does a small child go with? | **Decided 2026-12-24:** boys with the father, girls with the mother, babies with the mother | 7 |
| 8a | Which size are the badges? | **Decided 2026-12-24:** both, staff choose: 10.5 × 14.8 cm or 8.6 × 5.4 cm | 8 |
| 8b | Are women's photos printed on the badges? | **Decided 2026-12-24:** staff choose: photos for everyone, for men only, or none | 8 |
| 8c | Which phone numbers are on the badges? | **Decided 2026-12-24:** the guide's Saudi number, which the QR code calls, the guide's Algerian number, then the agency's | 8 |
| 8d | Is the passport number on the badges? | **Decided 2026-12-24:** no, anyone who finds a badge could read it | 8 |
| 8e | Which label sheets? | **Decided 2026-12-24:** three usual sizes, staff choose: 4, 8 or 24 per page | 8 |
| 8f | How many labels per pilgrim? | **Decided 2026-12-24:** staff choose, 1 to 5; 2 for luggage and 1 for Zamzam to start with | 8 |
| 8g | Which phones are on the luggage label? | **Decided 2026-12-24:** the guide's and the agency's; the pilgrim's own number stays private | 8 |
| 8h | Is the room number on the luggage label? | **Decided 2026-12-24:** yes, or an empty box when it is not known yet | 8 |
| 8i | Are the passport numbers on the list for the hotel? | **Decided 2026-12-25:** staff choose, yes at the start | 8 |
| 8j | Are the pilgrims' phones on the bus list? | **Decided 2026-12-25:** yes, with empty boxes for the roll calls | 8 |
| 8k | What is ticked on the airport list? | **Decided 2026-12-25:** only who is present | 8 |
| 8l | What makes a file incomplete? | **Decided 2026-12-25:** papers, steps not finished, money still to pay, mahram missing; not the room or the bus | 8 |

## What we need from you or the pilot agency

| What | Piece | Without it |
|---|---|---|
| 20 to 30 passport photos taken with a phone, with their owners' agreement | 1 | Tested on invented passports only: the real quality stays unknown |
| One blank Umrah contract and the 1448 rulebook | 2, 8 | We follow the Hajj model, and correct later |
| Two or three visa PDFs | 5 | The matching of visas waits |
| The Excel file an airline asks for | 8 | A general list, without the airline's own format |
| One real programme with its prices, costs and payment terms | 2 | Tested on invented figures (accepted 2026-12-22, corrected later) |
