# Look, words and the first day

Piece 7 of the UI audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md)), in three steps.

| Step | What | State |
|---|---|---|
| A | The same names and icons everywhere, one word per thing, readable text, the user menu | built on 2026-12-29 |
| B | Settings in sections, the sign-in page, the platform page | to do |
| C | First steps for a new agency, empty lists that offer to add the first one | to do |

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
