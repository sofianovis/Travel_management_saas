# Look, words and the first day

Piece 7 of the UI audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md)), in three steps.

| Step | What | State |
|---|---|---|
| A | The same names and icons everywhere, one word per thing, readable text, the user menu | built on 2026-12-29 |
| B | Settings in sections, the sign-in page, the platform page | built on 2026-12-29 |
| C | First steps for a new agency, empty lists that offer to add the first one | built on 2026-12-29 |

## Step A

### One word per thing

Use these words in every new text. French already had one word for each.

| Thing | Arabic | French | No longer used |
|---|---|---|---|
| The till, open or closed | الصندوق | caisse | الوردية |
| The drawer that holds the cash | الدرج | tiroir | |
| Paper given for money received or a booking | الوصل | reçu | إيصال |
| Paper for money paid out | سند صرف | bon de décaissement | |
| A line of the ledger | حركة | opération | معاملة |
| Any action ("was it saved?") | عملية | opération | |
| Money in / money out | المقبوضات / المصروفات | encaissements / décaissements | المدفوعات for money out |
| What a customer still owes | المتبقي | reste à payer | الديون |
| The customer | العميل | client | الزبون |
| Who sells to the agency | المورد | fournisseur | المزود |
| Who recorded it | الموظف | employé | المسؤول, Agent, Responsable |
| National number (NIN) | رقم التعريف الوطني | N° national | الهوية الوطنية, الرقم الوطني |
| Passport number | رقم الجواز | passeport | رقم جواز السفر |
| Visa | تأشيرة | visa | فيزا |
| Excel | Excel | Excel | إكسل |

The server's messages follow the same words. Notes written before keep the old ones.

### Names and icons of the pages

`components/shell/menu.ts` is the only place with a page's name and icon. A page of the menu
starts with `<PageTitle page="…" />`, which reads them there. The crescent is Umrah
everywhere; the plane is for flights.

### Text sizes

- 16 or 14 px (`text-base`, `text-sm`): what is read all day. Names, amounts, phone numbers,
  passport numbers, references.
- 13 px (`text-xs`, set in `app/globals.css` instead of Tailwind's 12): labels and remarks.
- Nothing smaller on the screen. Printed badges and labels have their own sizes.
- `font-mono` names real typefaces: "monospace" alone is Courier New on Windows, too thin.

### The user menu

`UserMenu` in the top bar: my account, the language, sign-out. On phones the three are in the
menu (`MenuDrawer`), away from the search. Typed text not saved is asked about before signing
out. "My account" pressed on the settings page only changes the tab: `GoLink` sees that the
page is the same, so what is typed stays.

A quick task still to do is not deleted without a question; a finished one is.

## Step B

### The agency's settings in five parts

Identity and contact, licence and insurance, bank and till, printed terms, Umrah. It is still
one form with one save button: every part stays mounted, so typed text is kept when the part
changes, and only what was changed is sent.

- `lib/forms/agency-parts.ts` says in which part each field is. A new field does not compile
  until it has a part there.
- The open part is in the address (`/settings?section=licence`), so a link can go straight to
  it: the notice about a licence or an insurance that ends does.
- A dot beside a part's name: amber when something there is not saved, red when a field is
  refused. A refused save opens the part with the first wrong field and puts the keyboard in it.

### Sign-in

- The logo, as in the menu.
- Every password field (`TextField type="password"`) has a button that shows what is typed.
  No dots in an empty field: it looked filled.
- "Too many attempts" says in how many minutes the next one is accepted (`waitMessage` in
  `backend/src/auth/auth-throttle.ts`): sign-in, codes, forgotten password, registration.

### The platform page

- A search in the browser, since the page has the whole list: agency, address, admin's name or
  email, whatever the order of the words and however the hamzas are written. All, active,
  suspended.
- One button per row, "enter" (or "activate"). Suspending, turning off two-step sign-in and
  deleting are in the row's menu, under the same conditions as before.
- On phones each agency is two lines that open.

## Step C

### First steps

A new agency's admins find five steps at the top of the home page (`FirstSteps.tsx`): the
logo, the branch's address or phone, a second account, the first customer (typed or imported),
the first booking (ordinary or Umrah).

- `GET /settings/first-steps` reads them from the records: nothing is ticked by hand, and a
  record made anywhere, by anyone, finishes its step.
- "Hide" puts the list away for all the admins of the agency, for good
  (`AgencySettings.firstStepsHidden`): someone who works alone has no staff to add. Once all
  five are done, the list says so and has a button to close it.
- Agencies that had a booking when this was built never see it (the migration, and
  `getSettings` for those without settings).

### Lists with nothing in them

`NothingYet` (`components/data/`) says that there is nothing yet and offers the first entry:
bookings, customers, ledger, Umrah programmes, flights, and the bookings and pilgrims of a
programme that is open. Only when nothing is searched or filtered: a search without a result
keeps "no match". The button follows the same right as the one at the top of the page.
