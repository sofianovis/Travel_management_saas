# Lists on the phone

Interface audit, piece 5 (`UI_AUDIT_2026-12.md`). Step A, built on 2026-12-28: the bar at the
bottom, the shared parts, and the bookings page. No database or API change.

| Bookings, on a 390 × 844 phone | Before | After |
|---|---|---|
| Whole bookings on the first screen | 0 | 7 (the drawing had 8) |
| Height of one booking | 399 px | 54 px |
| One page of 25 bookings | 13 screens | 2.3 |

## The bar at the bottom (`shell/BottomBar.tsx`)

- Under 768 px: Today, Bookings, **+**, Umrah, Customers. Finance and Settings stay in the menu.
- **+** asks what to add (booking, Umrah, payment, customer) and opens its window over the page.
  The windows are loaded at the first use (`entries/EntryWindows.tsx`, shared with the home page).
- `--bottom-bar` (globals.css) is its height, 0 on wider screens. Whatever sticks to the bottom
  of the screen uses `bottom-(--bottom-bar)`, never `bottom-0`.
- The top bar names the page, so the page's own title is only read out (`max-md:sr-only`).

## Parts for every list

- **`ShortCardRow`** (`data/CardTable.tsx`): where a table has no room for its columns, a row is
  two lines (who and how much; when, what, and what is wrong with the money). A press opens the
  rest and the buttons. Used with `<CardTableBody short>`.
- **`ListFilters`**: on phones the search stays at the top while the list scrolls, and one button
  opens the filters and says how many are on. The list's section must be `overflow-clip`, not
  `overflow-hidden`, or the search cannot stay.
- **`RowAction`, `RowMenu`**: buttons with a word on phones, icons in a table. Cancel and delete
  are last, in "more", at every size.
- **`StatStrip`**: the page's numbers in one line, on phones.
- **`useListTop`**: a new search, filter, order or page starts at the first row.
- **`useReturnFocus`**: closing a window gives the focus back also when it was opened from a menu,
  or took the place of another window.

## Choices

- A payment the bank has not paid yet says "to collect", never "paid".
- Ticking several rows starts with "select". The rows then show their reference, because the
  warnings name bookings by reference, and the bar of actions stays in view.
- Sorting and the export are with the filters on phones.

## Step B: the other five lists

Built on 2026-12-28. No database or API change. Rows are 54 px, as in the bookings.

| List | First line | Second line | Whole rows on the first screen (390 × 844) |
|---|---|---|---|
| Customers | name, phone | Latin name, passport expired, ending soon or being renewed | 9 |
| Finance | who, amount in or out | date, category, method; voucher number, or its state when not confirmed | 4 |
| Debts | who, what is left | trip and date, since when it is late | 9 |
| Programmes | name, free seats | departure, seats taken | 4 (all there were) |
| Bookings of a programme | family, what is left | number of pilgrims, what is late or next | 11, once scrolled to |

- **`page`** in a short row: a customer or a programme has its own page, so a press goes there and
  the arrow opens the row. Elsewhere the whole row opens it.
- **`useShortDue`** (`payments/`): the money of a booking says the same in every list.
- **`MoreMenu`** (`data/`): page buttons with no room on phones. Finance keeps debts and the till
  in view; profits, report and export are in the menu. Umrah: flights and new programme.
- In the debts window a small bell marks a customer already reminded; the open row says when and by
  whom. Call, WhatsApp and payment are in the open row.
- At every size: deleting a customer or a programme, cancelling an entry, withdrawing from a
  booking and closing a programme are in "more".

## Next

- Step C, on the computer: lower rows, and column names that stay in view.
