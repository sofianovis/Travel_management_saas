# What the screen shows is right

Step A of piece 2 of the interface audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md), findings B1, B2, B5, B6 and part
of B9 to B14). How pages fit the screen, how dates and phone numbers are written, and what red means, since 2026-12-28.

## 1. Every width

- On a phone the menu is a drawer. Up to 1343 pixels (tablets, small laptops) it is a narrow strip beside the page,
  each icon with its name under it. From 1344 pixels it is whole. Lists then keep the room their columns need.
- The search box is never narrower than 224 pixels. The user's name leaves first (below 1024 pixels).
- A list is a table when all its columns fit, else cards. The buttons at the end of a row stay in view even if the
  table has to scroll. In the bookings list the staff column goes first.
- Number cards place their icon beside the amount or above it, and their columns follow the room beside the menu.

**In the code.** Never decide with the width of the screen what depends on the room beside the menu:

- Number cards: `<StatGrid columns={…}>` around `<StatCard>` (`frontend/src/components/data/StatCard.tsx`).
- Lists: `<CardTable>`, with `wide` when the columns need more than 48rem. Inside, the variants `as-cards:` and
  `as-table:` (`frontend/src/app/globals.css`), never a container width written by hand.
- The row above a list wraps (`flex-wrap`), with `<SearchInput>` as its search box.

## 2. Dates, phone numbers, references

- A date is written day/month/year ("27/12/2026"), or in words. A date and its time stay on one line.
- The API, the database, exported Excel files and file names keep "2026-12-27", which sorts correctly. One button of
  the visa file also copies this form, because some official sites ask for it.
- The activity log is saved as text: entries made before this step keep the old form.
- **Known limit.** The date fields themselves are drawn by the browser, in the order of the browser's own language.
  The date in words under the field is there for that.

**In the code.** In a page: `<Day date={…} />` and `<DayTime at={…} />` (`frontend/src/components/data/Day.tsx`). In a
sentence: `isolatedDay()`; in a message that is sent: `dayFirst()` (`frontend/src/lib/format.ts`,
`backend/src/common/dates.ts`). A phone number or reference inside a text goes through `isolated()`, or it can read
backwards in Arabic.

## 3. Colours

| Colour | Means |
|---|---|
| Red, filled | the main button, the page you are on in the menu |
| Red text or frame | late, ended, refused, a loss, missing cash; deleting |
| Orange | soon, waiting, to check |
| Green | received, done |
| Dark grey | what is chosen: a filter, a period, a page, a tick; the frame of the field being typed in |
| Blue | links in a text |

Money still to collect is not red: only what is late is. Money spent is not red either: its label or a minus sign says it.

**In the code.** The chosen one among several buttons: `<Button variant="chosen">`. Filters: `<ChoiceButtons>`.

## 4. The meaning of the money

Step B, since 2026-12-28. The four Arabic words were confirmed by the agency (decision 8).

| Money | Arabic | French |
|---|---|---|
| comes in | المقبوضات | Encaissements |
| goes out | المصروفات | Décaissements |
| is given back to a customer | إرجاع المال للعميل | Remboursement |
| was given back by a supplier | ما أعاده المورد | Rendu par le fournisseur |
| still to collect | المتبقي على العملاء | Reste à payer par les clients |

«استرجاع» is only left for recovery codes, «مدفوعات» only for what a customer paid on a booking.

- **Late.** What is still to collect is never called a debt and is not red. Under each total, a line says which part of it
  is late, in red (`<LateNote>`). Lists of who owes money put the late ones first.
- **Profit.** A figure that only comes from missing costs is never shown as a profit (`frontend/src/lib/finance/profit.ts`,
  the same on screen and on paper):
  - every cost is known: the profit, green or red;
  - some are missing: "at most …", because the real one can only be lower. No margin;
  - none is known: "Enter the costs first".
- **Branch.** Above the numbers and lists that count one branch, `<BranchShown>` says which; the two printed reports say it
  too (`<PrintedScope>`), and name the person when they only see their own entries. Customers and Umrah belong to the
  whole agency. An agency with one branch sees nothing. In code: `useShownBranch()`.
- **Monthly target.** It is the whole agency's, so only an administrator who looks at all branches sees it, and only once
  one is written in the settings. New agencies start without one.

A tab keeps the branch it was opened with: a choice made in another tab applies to this one when it is loaded again, so the
name above the numbers is always the right one.

**Known limits.**

- Money a supplier gives back has no category of its own in the journal: typed as "other income", the profits page adds it
  to the result.
- Agencies created before 2026-12-28 keep the old target of 5,000,000 DA until they clear or change it in the settings: the
  database cannot tell a target someone typed from the old default.
- A programme with a flight cost and no hotel cost at all counts as complete, because some are sold without a hotel. A visa
  cost alone does not.
- The total still to collect on the list of programmes does not say which part is late; each programme does.
