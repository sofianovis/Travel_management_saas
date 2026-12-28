# Database migrations

The database schema changes only through the SQL files in `prisma/migrations/`,
applied in order by `prisma migrate deploy`. Introduced in roadmap step 8.

## Rules

- **Never run `prisma db push`.** It makes the database match `schema.prisma`
  by dropping whatever the schema does not describe, including data and the
  CHECK constraints below.
- **Never run `prisma migrate dev` or `prisma migrate reset` against a database
  holding real data.** When they detect differences, they offer to reset (wipe)
  the database.
- Every migration is reviewed SQL. Generated SQL is a starting point: a column
  whose type changes is generated as DROP + ADD (data loss) and must be
  rewritten as `ALTER ... USING` (see `20261213000400_real_dates`).

## Commands (from `backend/`)

| Command | What it does |
| --- | --- |
| `npm run db:status` | Lists applied and pending migrations. |
| `npm run db:migrate` | Applies pending migrations (`prisma migrate deploy`): never resets, needs no shadow database. |
| `npx prisma generate` | Regenerates the client after a schema change. |

## Creating a migration

1. Copy the current schema before editing it:
   `cp prisma/schema.prisma /tmp/schema.before.prisma`.
2. Edit `prisma/schema.prisma`.
3. Generate the SQL into a new folder named `<UTC timestamp>_<what>`:
   ```sh
   mkdir prisma/migrations/20270101120000_add_something
   npx prisma migrate diff --from-schema /tmp/schema.before.prisma \
     --to-schema prisma/schema.prisma --script \
     > prisma/migrations/20270101120000_add_something/migration.sql
   ```
4. Review and edit the SQL. Look for data conversions, defaults to backfill
   before `SET NOT NULL`, and CHECK constraints to update. Add a header comment
   saying why.
5. Back up, then apply:
   `docker exec elnouzalaa_postgres pg_dump -U <user> -d <db> -Fc > backups/<name>.dump`,
   then `npm run db:migrate`.
6. Check that the database matches the schema (expect "This is an empty migration"):
   `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`.

## Existing databases (created before step 8)

These databases already contain everything in the baseline. Record it as
applied, then deploy the rest:

```sh
npx prisma migrate resolve --applied 20261213000000_baseline
npm run db:migrate
```

Before that, make sure the step 7 file-storage tables exist. The baseline
includes them; a database that missed step 7 must be compared first with
`migrate diff --from-config-datasource`. A new, empty database just runs
`npm run db:migrate`.

## What Prisma does not see

Prisma ignores these database objects, so they live only in migration SQL.
`migrate diff` neither shows nor drops them.

- **CHECK constraints** on coded columns: roles, plans, statuses, types,
  payment methods, file purposes and `HH:MM` times. They are created in
  `20261213000500_value_guards`. Each allowed-value list must equal the
  matching DTO constant; `src/common/validation/db-guards.spec.ts` fails when
  they differ. To change a list, write a migration that drops and re-adds the
  constraint, and update the DTO in the same commit.
- **`Customer_passport_check` and `Customer_nin_check`**: passport and national
  numbers are stored clean, capitals and digits only (`DOCUMENT_NUMBER_PATTERN`
  in `src/common/validation/fields.ts`; db-guards.spec.ts compares them). Prisma
  does see the unique indexes that go with them (`@@unique` on Customer).
- **`User_rights_check`** and **`User_refundLimit_check`**: only known rights
  (`RIGHTS` in `src/common/auth/rights.ts`) and a refund limit that is not
  negative. Removing a right later means a migration that also takes it out of
  every `User.rights` list. Extended in `20261230000000_import_right`.
- **`AgencySettings_licenceCategory_check`**: a licence is of category A or B
  (`LICENCE_CATEGORIES` in `src/settings/dto/update-settings.dto.ts`;
  db-guards.spec.ts compares them). Created in `20261227000000_agency_licence`.
- **`Pilgrim_kind_check`** and **`AgencySettings_childAgeLimit_check`**: the kinds
  of Umrah traveller (`PILGRIM_KINDS` in `src/umrah/dto/umrah.dto.ts`) and a
  child's age limit between 3 and 18 (`CHILD_AGE_LIMITS` in
  `src/settings/dto/update-settings.dto.ts`; db-guards.spec.ts compares them).
  Created in `20261231000000_umrah_travellers`, which also replaced
  `Pilgrim_roomType_check` to add single and five-person rooms.
- **`UmrahStay_city_check`**, **`UmrahStay_meals_check`** and the limits of
  `UmrahPackage.season`, `UmrahStay.nights`, `UmrahStay.distance` and
  `UmrahDay.day`: the lists and limits of `src/umrah/dto/umrah.dto.ts` and
  `src/umrah/umrah-season.ts` (db-guards.spec.ts compares them).
  **`UmrahStay_otherCity_check`**: a city's name is stored for "other", and only
  then. Created in `20270101000000_umrah_offer`.
- **`AgencySettings_cancellationBase_check`** and **`AgencySettings_cancellationClaim_check`**:
  the agency's two rules about Umrah withdrawals (`CANCELLATION_BASES` and
  `CANCELLATION_CLAIMS` in `src/umrah/umrah-terms.ts`; db-guards.spec.ts compares
  them). **`AgencySettings_umrahTerms_check`**, **`UmrahPackage_terms_check`** and
  **`UmrahBooking_terms_check`**: terms are a JSON object or nothing; the API
  checks what is in them. Created in `20270102000000_umrah_terms`, which also
  added the `deposit.waive` right to `User_rights_check` and gave it to branch
  managers whose rights had been chosen one by one.
- **`UmrahFlight_seats_check`**, **`UmrahFlight_season_check`** and the checks of
  `UmrahFlightLeg` (`direction`, `position`, `arrivalDays`, `departureTime`,
  `arrivalTime`): the lists and limits of `src/umrah/dto/umrah-flight.dto.ts`.
  A flight has at most four planes each way. Created in
  `20270103000000_umrah_flights`, which also renamed `UmrahPackage.flight` (the
  airline's name) to `airline`. `UmrahPackage_flightId_fkey` is checked at the end
  of the transaction, so an agency can be deleted with its flights and programmes.
- **`Customer_meningitisType_check`**: `MENINGITIS_TYPES` in
  `src/customers/dto/customer.dto.ts` (db-guards.spec.ts compares them).
  **`Customer_passportExpected_check`**: the day a new passport is expected is
  kept only while `passportRenewing`. Created in `20270104000000_pilgrim_papers`,
  which also added `customer_vaccine` to `StoredFile_purpose_check`. A new link to
  `StoredFile` must also be added to `LINKS` and `sweepOrphans` in
  `src/files/files.service.ts`: files without a link are deleted after a day.
- **`Pilgrim_mahramRelation_check`**, **`AgencySettings_mahramRule_check`**:
  `MAHRAM_RELATIONS` and `MAHRAM_RULES` in `src/umrah/umrah-mahram.ts`
  (db-guards.spec.ts compares them). **`Pilgrim_mahramId_check`**: a mahram is
  someone else, always with their relation. A relation alone is allowed: it is what
  `Pilgrim_mahramId_fkey` (`SET NULL`) leaves when the mahram withdraws. Created in
  `20270105000000_mahram`.
- **`AgencySettings_pilgrimDocuments_check`**: `PILGRIM_DOCUMENTS` in
  `src/umrah/umrah-documents.ts` (db-guards.spec.ts compares them). Created in
  `20270106000000_pilgrim_documents`.
- **`PilgrimStep_step_check`**, **`PilgrimStep_state_check`** and
  **`AgencySettings_followUpSteps_check`**: `FOLLOW_UP_STEPS` and `STEP_STATES` in
  `src/umrah/umrah-steps.ts` (db-guards.spec.ts compares them).
  **`PilgrimStep_date_check`**: a step still to do has no date. Created in
  `20270107000000_pilgrim_steps`, which also moved `Pilgrim.visaStatus` and
  `visaNumber` there and dropped both columns.
- **`UmrahRoom_roomType_check`**: `ROOM_TYPES` in `src/umrah/dto/umrah.dto.ts`
  (db-guards.spec.ts compares them). Created in `20270110000000_umrah_rooms`, which
  also moved `Pilgrim.roomNumber` to rooms in every hotel of the programme and
  dropped the column. `UmrahRoomPlace` names its room and its stay in one foreign
  key, so nobody can be in a room of another hotel.
- **`UmrahBooking_refundDue_check`**: the money still to give back after a
  withdrawal is a part of the money kept (`cancellationFees`), never more.
  Created in `20270102000100_umrah_refund_due`.
- **`UmrahInstalment_amount_check`**: a payment planned on a booking is more than
  zero. Created in `20270108000000_umrah_instalments`, which also added the
  `payment.extend` right to `User_rights_check` and gave it to branch managers
  whose rights had been chosen one by one.
- **`GeneralBooking_refundDue_check`**: money promised to a customer exists only
  on a cancelled booking, and never above what was paid.
  **`AgencySettings_cashWithoutTill_check`**: `CASH_RULES` in
  `src/shifts/till.ts` (db-guards.spec.ts compares them). Created in
  `20270113000000_money_windows`, which also added the `payment.cancel` and
  `banned.accept` rights to `User_rights_check` and gave them to branch
  managers whose rights had been chosen one by one.
- **`PaymentReminder_channel_check`**: `REMINDER_CHANNELS` in
  `src/finance/finance-rules.ts` (db-guards.spec.ts compares them).
  **`PaymentReminder_booking_check`**: a reminder names one booking, ordinary or
  Umrah, never both. Created in `20270114000000_payment_reminders`.
- **`User_twoFactor_check`**: two-step sign-in is on (`twoFactorEnabledAt`)
  only with a secret to check the codes against. Created in
  `20261228000000_two_factor_sign_in`, which also ended the platform admin's
  open sign-ins so the next one sets two-step sign-in up.
- **`TillShift_one_open_per_user`**, a partial unique index that allows at most
  one open till shift per user.
- **`FinanceTransaction_permanent`**, a trigger that keeps the money journal as
  it was written: no entry can be deleted, its amount, cost, type, method, date,
  number and booking never change, and its status only moves forward. Created in
  `20261224000000_permanent_ledger`; tested in `test/e2e/permanent-ledger.e2e-spec.ts`.
  A later migration that must convert these columns has to disable it and enable
  it again in the same file (`ALTER TABLE "FinanceTransaction" DISABLE TRIGGER
  "FinanceTransaction_permanent"`). `TRUNCATE` does not fire it: only the test
  setup uses that.

## Duplicate customers

`20261225000000_unique_customer_documents` stops if two customers of one
agency share a passport or national number, or if a number holds characters
other than letters and digits. The error lists them, and the database stays
as it was: PostgreSQL runs the whole file as one transaction. Nothing is
merged or deleted automatically: the agency says which file is right, then the
other one is corrected (a typo) or deleted if it has no history. Then mark the
failed attempt and apply again:

```sh
npx prisma migrate resolve --rolled-back 20261225000000_unique_customer_documents
npm run db:migrate
```

## Value conventions

- **Money** is `numeric(14,2)` (`Decimal` in code, see `src/common/money.ts`),
  sent as JSON numbers.
- **Calendar dates** are `DATE` (`Date` at 00:00 UTC in code, see
  `src/common/dates.ts`), sent as `"YYYY-MM-DD"`. The conversions happen in
  `src/common/serialization/response-serializer.ts`; a new date-only column
  must be added to `DATE_ONLY_FIELDS` there.
