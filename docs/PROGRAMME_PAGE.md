# The page of an Umrah programme

Piece 6 of the [UI audit](UI_AUDIT_2026-12.md). In steps, like the others:

| Step | What | State |
|---|---|---|
| A | Short top, tabs in view, an address for each tab, search and "late" in the bookings | built on 2026-12-29 |
| B | On a phone, a pilgrim is plain text with what is missing; a press opens one sheet to change it | built on 2026-12-29 |
| C | "Departure pack": tick the lists, choose the language once, print them together | built on 2026-12-29 |
| D | The next departure first; a family entered from its passport photos | built on 2026-12-29 |

No database change. Step D adds one order to `GET /umrah`; steps A, B and C change nothing in the API.

## Step A

- **The top** (`ProgrammeTop.tsx`): what it is and what to do; then seats, incomplete files and
  money. "Prices and hotels" opens the rest, costs included. Edit, print the list, export and copy
  the numbers are in the "⋮" menu.
- **The tabs** (`ProgrammeTabs.tsx`) stay at the top of the screen, and the column names stop under
  them. The tab pressed is marked at once; the list of a big group takes about a second to draw.
- **The address** (`use-programme-address.ts`):

| Part | Values |
|---|---|
| `tab` | `manifest`, `followUp`, `rooms`, `offer`, `print`; none: the bookings |
| `q` | what is searched in the bookings, or among the pilgrims |
| `late=1` | bookings with a late payment |
| `files` | `complete` or `incomplete` |
| `alone=1` | pilgrims who still need a mahram or a companion |

  Another tab starts without a search or filter. The hotel chosen in the rooms and the step chosen in
  the follow-up are not in the address.
- **Links to an Umrah booking** (search on top, customer's file, finance, profits) open it alone, with
  `packageHref(id, { q: reference })`. Those to a pilgrim open the pilgrims.
- Both searches compare as the search on top does: without accents, hamzas or capitals, and phone
  numbers however they are written.

## Step B

- **Without room for the table** (`useNarrow`: under 48rem, where `CardTable` would turn into cards),
  the pilgrims are a plain list (`PilgrimList.tsx`): the name, kind, type of room and bus, then what is
  wrong or missing. Nothing can be changed by a slip while scrolling. Only what fits is drawn: the
  table is not built and then hidden.
- **A press opens one window** (`PilgrimSheet.tsx`): kind, room, bus, price, mahram, contract and
  documents. It is the pilgrim's file (`PilgrimFileDialog`) with the fields above it. Each field is
  saved by itself, as in the table.
- The choice of a mahram and the customer's form open **over** it, so a field not saved yet is kept.
  Back closes one window at a time.
- What the computer says in a message at the top (the price of the programme for another room, a
  signed contract that no longer matches) is written in the window itself.
  If the window was closed before the answer came, the usual message says it.
- Turning a tablet does not lose what is typed: the table stays (as cards) until the field is saved.
- A contract is printed with the price as it is now, also when the button is pressed right after typing
  it (`UmrahPrint.tsx`). The table gains this too; otherwise it is as it was on a computer.

## Step C

- **"Lists for the departure"**, first of the lists in the print tab (`PackPanel.tsx`): tick the lists,
  press once, choose the language once. One print window opens; each list starts on a new page, and so
  does each hotel and each bus.
- **In it**: the travellers, the rooms by hotel (every hotel), the buses, the airport, and the
  incomplete files. The last one is **not ticked at first**: it says who owes money, and the others are
  given to people outside the agency.
- **Not in it**: badges and labels, which go on another paper at a size that must not change.
- Under each list ticked: what it will come out without, as when it is printed alone. A list with
  nothing to print cannot be ticked (`listState`, `lib/umrah/lists.ts`).
- The page asks to print on one side of the paper: otherwise the hotel's list could be on the back of
  the guide's.
- What is ticked is kept until the programme is left, not from one programme to the next.

## Step D

**The next departure first.** The list of programmes starts with the group that leaves soonest; then
come those without a date, then those that left, the latest first (`sort=next`, the default of
`GET /umrah`; `umrah-package-order.ts`). A press on "Travel date" puts the latest first, another press
comes back. Before, the furthest departure was on top.

**A family from its passport photos** (`FamilyPhotosDialog.tsx`, `use-family-photos.ts`), first button
of the booking window. The photos are read on our own server, as on the import page, whose parts it
uses (`usePassportBatch`, `PhotoCard`). It needs no more rights than booking.

1. Photos chosen together, or added one by one: a phone takes them that way.
2. Each passport beside its photo: staff compare, correct, confirm. **Nothing can be added before all
   are confirmed or left out.** A passport that ends before the trip, or within 6 months after it, is
   pointed out.
3. Who pays, if the booking has no payer yet, and what each one is to the payer. The relations offered
   go with the sex on the passport.
4. "Add to the booking" creates the files one by one, the payer's first, the others in their family,
   each with its photo and expiry date. If one is refused, those made stay and staff go on from there.

- **Already a customer** (same passport number, or staff say it is the same person): their file is used
  as it is, and nothing typed on the card goes into it. Their own family does not change.
- **The same name and birth date on two photos** (an old and a new passport): staff decide first.
- **The payer cannot change** once others are in their family.
- The files stay if the booking is then given up, as with the quick form.
- Not done: a customer's new passport is not written in their file from here. The Arabic name is not
  on the line the reader uses: without it, the Latin name takes its place until staff type it.
- Tried on invented passports only. Real photos remain to be tried (phase 2, piece 1).

The quick form for a new customer now asks for the passport's expiry date too.

## What stays at the top (globals.css)

- `--page-top`: under the "could not be read" line.
- `--list-top`: where column names stop. A section with a bar of its own adds the bar's height, which
  `useBarHeight` writes as `--bar`.

## Measured (1366 × 768, programme of 20 bookings)

| | Before | After |
|---|---|---|
| Where the first booking starts, Arabic / French | 703 / 737 px | 348 / 348 px |
| Full bookings on the first screen, Arabic / French | 1 / 0 | 6 / 6 |
| Full pilgrims on the first screen | 0 | 4 |
| Full bookings on the first screen of a phone (390 × 844) | not measured | 5 |

The audit's drawing had 8 bookings: it also had a lower bar at the top of every page. In French, the
top takes a third line when payments are late.

Pilgrims of a programme of 51, on a phone (390 × 844) with the processor slowed 4 times:

| | Before | After |
|---|---|---|
| From the press on the tab to the list | about 3.8 s | about 0.8 s |
| Length of the list | 24 screens | 3.6 screens |
| Buttons and fields in it | 338 | 54 |
