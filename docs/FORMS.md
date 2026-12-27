# What is typed is never lost

Step C of piece 1 of the interface audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md), findings A9 to A12, B3, B8 and
B9). How windows, fields and lists behave since 2026-12-27. All of it is in the frontend, except the limits of dates.

## 1. Closing a window

- A window that holds text not saved asks before it closes, whichever way: Escape, the cross, Cancel, or the
  browser's Back button. A window where nothing was typed closes at once.
- A press beside a window with a form does nothing: it is nearly always a slip. While a form is being saved, the
  window waits for the answer.
- The recovery codes of two-step sign-in are shown once: only the button under them closes that window.
- Settings and the import of customers ask in the same way before the page is left: by a link, the search, Back or
  signing out. Closing or reloading the browser's tab gets the browser's own question.

**In the code.** Every form in a window calls `useTyped(isDirty, isSubmitting)`
(`frontend/src/components/ui/window-guard.tsx`); the shared `Dialog` does the rest. "Cancel" is `<DialogCancel />`,
never a button that calls `onClose` itself. A page that holds text renders `<LeaveGuard active={isDirty} />`. A form
that changes a field by itself uses `setValue(…, { shouldDirty: true })`, or an empty form would ask for nothing.

## 2. The Back button

Back closes the window on top, not the page (`frontend/src/lib/back-button.ts`). While a window is open, one extra
entry of the same page stands in the browser's history, with a mark. It is taken away when the last window closes,
before going to another page, and when it is found left behind (the page was loaded again with a window open).

- From a window or the phone's menu, go to another page with `useGoTo()` or `<GoLink>`, never `router.push`.
- Filters change the address with `replaceQuery()`, never the router: nothing is asked of the server, so they work
  without a connection.

**Known limit.** A long press on Back, which jumps several pages at once, is not held.

## 3. Amounts and dates

- "20.000", "20 000", "20,000" and Arabic digits are all twenty thousand. One or two digits after the last point or
  comma are centimes. What is not clearly an amount is refused, never guessed (`readAmount`,
  `frontend/src/lib/forms/typed.ts`).
- The amount is repeated under the field while typing: in figures, and in words in the money windows.
- A date is repeated in words ("lundi 4 mai 2020"), so that the day and the month are not mixed up. Years outside
  1900 to 2100 are refused, by the server too (`backend/src/common/dates.ts`; a test compares the two). A date left
  half typed is refused with a message, where the browser alone would have sent none without a word.
- Fields: `<TextField amount>`, `type="date"`; outside a form, `AmountInput` and `DateInput`. To work out something
  from a date being typed (nights, a deadline), pass it through `usableDay()`.

## 4. Small fields saved one by one

Prices, buses, visa numbers and dates in the pilgrims' lists (`frontend/src/components/form/Cell.tsx`) are saved on
Enter or when the field is left. A refused value stays in its field, in red, with the reason. Enter tries again and
Escape gives the saved value back. The same happens when the server does not answer.

## 5. Customers

- Man or woman starts empty: a woman filed as a man would get no mahram warning.
- The phone is optional under the agency's child age (Settings), once the birth date is typed.
- A follow-up note left in its box is saved with the file.
- Required fields carry a red star. In the ledger, an admin with several branches must choose one: an entry without
  a branch would be missing from that branch's figures.

## 6. When the server cannot be read

- A list keeps the last data that was read. One yellow line above the page says so, with "try again"; an open window
  has the same line at its foot. It goes away by itself once the connection is back.
- What was never read says "could not be read", with the button: never "nothing here", nor a grey placeholder for
  ever. The number cards and the monthly target say it too, instead of showing 0.
- The search says when a section could not be searched, instead of "no result".
- A document waits for the agency's details, and a receipt for what is left to pay, rather than printing without.

**In the code** (`frontend/src/lib/api/reading.ts`). Lists by page keep their data through `useKept`. A place that
reads something handles its error with `<ReadFailed error={error} />`. A refusal by the server (400 to 499) shows its
own message and no button: asking again would change nothing.
