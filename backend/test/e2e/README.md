# End-to-end tests

These tests call the real API over HTTP, backed by a real PostgreSQL database.
They cover the rules where a bug would leak or lose data: sign-in, agency
(tenant) isolation, branch isolation, money and the finance ledger.

| File | What it proves |
| --- | --- |
| `auth.e2e-spec.ts` | Security headers, sign-in, forged tokens, live role/branch changes, deactivation, suspension, impersonation, rate limits |
| `tenant-isolation.e2e-spec.ts` | One agency can never read, change, delete or reference another agency's records |
| `branch-isolation.e2e-spec.ts` | Staff see only their branch (activity log included), deletes need a right, staff without a branch see nothing |
| `ledger.e2e-spec.ts` | Booking and Umrah money always matches the finance entries (append-only corrections, refunds, till link) |
| `permanent-ledger.e2e-spec.ts` | The database refuses to delete or rewrite the journal; old and new values in the activity log |
| `money-and-dates.e2e-spec.ts` | Exact centimes, `YYYY-MM-DD` dates, database CHECK guards |
| `staff-rights.e2e-spec.ts` | Rights per staff member: role defaults and custom lists, live changes, the daily refund limit (split and parallel refunds), hidden costs, discounts, own-entries journal, exports logged, database CHECKs |
| `profits.e2e-spec.ts` | The profit report: sales and costs of the bookings made in a period by service, programme, employee or branch; cancelled bookings (fee kept against what the supplier kept); bookings without a cost named; other income, expenses and supplier payments; branch scope and the right |
| `customer-duplicates.e2e-spec.ts` | One customer per passport and national number in an agency, whatever the spelling; the check while typing; the database refuses too |
| `pilgrim-papers.e2e-spec.ts` | Family names, a relative to call, a passport being renewed, the meningitis vaccine and its certificate: on the customer file, in an import and on the programme's list |
| `mahram.e2e-spec.ts` | The mahram of a pilgrim: someone on the same programme, the trace left when they withdraw, and the rule each agency chooses |
| `pilgrim-documents.e2e-spec.ts` | What a pilgrim's file must hold: the agency's own list, the scans on file, and the papers staff tick, one by one or for a booking |
| `pilgrim-steps.e2e-spec.ts` | The follow-up of a pilgrim: ONPO, insurance, Nusuk and visa with their date, number and author, one by one or for a group, and the steps each agency follows |
| `records.e2e-spec.ts` | Create/update/delete contracts of customers, bookings, finance entries and settings |
| `shifts.e2e-spec.ts` | Till open/close rules and expected-cash maths |
| `umrah.e2e-spec.ts` | Server prices, capacity, blacklist, refunds, package close and delete rules |
| `umrah-flights.e2e-spec.ts` | Flights with their stops; programmes follow the dates of their flight and share its seats, even when two sell the last ones at once; rights, another agency, deletion |
| `umrah-rooms.e2e-spec.ts` | Rooms of each hotel of a programme: who fits in, moves, the automatic proposal, the hotel's numbers, the copy from one hotel to the next, and what happens when a child needs a bed, someone withdraws or a hotel is removed |
| `umrah-instalments.e2e-spec.ts` | Payment dates of an Umrah booking: proposed from the terms, settled oldest first, adjusted when the price or the departure changes, and who may go past the last day |
| `pay-before.e2e-spec.ts` | The last day to pay a flight, hotel, visa or transport booking, who may go past the trip, and what is late or next in the debts list, for these and for Umrah |
| `files.e2e-spec.ts` | Upload checks, who may read a file, attachment lifecycle, disk cleanup |
| `platform-admin.e2e-spec.ts` | Activity feed, lookups, agency plan/subscription/status/delete |

## Running them

1. Start PostgreSQL (`docker compose up -d db` from the repository root).
2. Add `TEST_DATABASE_URL` to `backend/.env` (see `.env.example`). Use the same
   user and password as `DATABASE_URL`, with a database name ending in `_test`.
3. From `backend/`:

   ```bash
   npm run build
   npm run test:e2e
   ```

## How it works

- `support/global-setup.ts` runs once. It refuses to start if `dist/` is older
  than `src/`. It then creates the test database if it is missing, applies every
  migration with `prisma migrate deploy` and **deletes every row**. That is why
  the name must end in `_test`: your development database is never touched.
- Each file starts its own API process (`node dist/main.js`) on a free port.
  This tests the real bootstrap (Helmet, validation, CORS), and each file
  starts with fresh in-memory rate limits.
- Files run one after another. Each creates its own agencies (with
  `@example.invalid` emails) through the public sign-up, so tests never
  depend on existing data.
- Uploaded files go to a temporary folder that is deleted at the end.
- What the API still does after it has answered (activity log, clean-up of
  files, emails, request log) is checked with `eventually`, never after a
  fixed pause: a pause is too short the day the machine is busy.
- No file starts in the last two minutes of the day in Algeria
  (`support/within-one-day.ts`): it would compare dates from before and after
  midnight.
- `support/api.ts` holds the helpers: `api.post/patch/del/get`,
  `registerAgency`, `addStaff`, `addBranch`, `makePlatformAdmin` (the only
  thing done directly in SQL, since the API rightly offers no way to do it),
  and `ledgerFor` to read finance entries.

Sign-up is limited to 5 per hour per process, so a file registers at most 4
agencies. `auth.e2e-spec.ts` uses all 5 on purpose, to test the limit itself.

CI runs the same commands against a PostgreSQL service container
(`.github/workflows/ci.yml`).
