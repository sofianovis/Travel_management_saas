# The page of an Umrah programme

Piece 6 of the [UI audit](UI_AUDIT_2026-12.md). In steps, like the others:

| Step | What | State |
|---|---|---|
| A | Short top, tabs in view, an address for each tab, search and "late" in the bookings | built on 2026-12-29 |
| B | On a phone, a pilgrim is plain text with what is missing; a press opens one sheet to change it | next |
| C | "Departure pack": tick the lists, choose the language once, print them together | |
| D | The next departure first; a family entered from its passport photos | |

No database or API change in step A.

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
