# Saving: once, and never over a colleague

Step A of piece 1 of the interface audit ([UI_AUDIT_2026-12.md](UI_AUDIT_2026-12.md), findings A1 and A2).
Two rules that every window that saves something follows.

## 1. A save is recorded once

**The problem.** The answer to a save can be lost: the network drops, the server restarts. The page then said
"failed", staff pressed again, and the payment, expense, booking or customer was recorded twice.

**The rule.** Each save has a key (a random UUID, header `Idempotency-Key`). When no answer comes, the page can send
the very same request again, with the same key. The server keeps, per person and key, what became of it (`SavedRequest`):

| The same key arrives again | Answer |
|---|---|
| The first save worked | its first answer, nothing is recorded |
| It is still running | waits for it, 10 seconds at most, then 409 `still_saving` |
| It was refused or failed, and nothing was recorded | runs normally |
| It was recorded, but its answer could not be kept (the server stopped at that moment) | 409 `already_saved` |
| It was recorded, and the request is another one | 409 `already_saved` |

**How it is exact.** The key is claimed before the work. The mark "recorded" (`savedAt`) is written inside the same
database transaction as the work itself, by `PrismaService.$transaction`: either both are there or neither.
A claim left by a server that stopped is taken over after 30 seconds. The new run gets a new `attempt`, and a
transaction whose attempt was replaced cannot commit, so a slow first run and its replacement never both record.

- Only routes marked `@SavedOnce()` do this. Sign-in and support routes never do: their answers hold secrets.
- The work of such a route goes in one interactive transaction, even when it is a single insert; or it is refused the
  second time by the state it leaves (a till already closed). After the commit, only what may be lost: the activity
  log, deleting replaced files.
- The request itself is not kept, only a keyed hash of it: a new account's password is in one of them.
- A test (`saved-once.spec.ts`) lists every POST route that is not marked: a new one must be marked or added there.
- The kept answer is what was sent to the page, so costs stay hidden from those who may not see them; they are
  hidden again when it is sent a second time, in case the rights changed.
- It holds personal data: deleted after 24 hours, and with the account.

**On the page.** `run((save) => save.post(path, body))`, with the `run` of `useApiAction()`. When no answer comes
(connection lost, 45 seconds without a word, server error), a window opens over the others: "we are not sure it was
saved", **Try again** or **Close and check the list**. Trying again sends what was sent, not what is on screen: the
lists behind may have changed, and a payment must not turn into another one. The promise waits for the end of it, so
the window that saves closes on `result.over`. If staff closed it meanwhile, nothing else is closed. After a try
without an answer, a refusal at the door (signed out, too many requests) still means "not sure": it says nothing of the
first try. Code: `frontend/src/lib/saving/`.

Not covered on purpose: importing a list (one request records many customers; the file is checked again before a
second try), dashboard tasks, rooms, and changes to several bookings at once. There the page says "it may have been
recorded, check first".

## 2. An edit never undoes a colleague's

**The problem.** An edit window sent every field, with the values it was opened with. Saving a new phone number
also put back the old address, and deleted for good a passport scan added in the meantime.

**The rule.** The window reads the record again when it opens, sends only the fields that were changed, and with them
`base`: what those fields held when the window read them.

```json
{ "phone": "0555000000", "base": { "phone": "0666000000" } }
```

The server compares under a lock on the record. For each field in `base`:

- it still holds the `base` value, or already the new one: saved. So the same edit sent twice is not a conflict, and
  edits need no key;
- it holds something else: nothing is saved, 409 `changed_meanwhile` with the fields, who changed each and when,
  and the record as it is now (`current`).

The page shows each of these fields: who, when, what is recorded now and what was typed. Staff save theirs, keep the
colleague's, or go back to the window, where nothing they typed is lost. What else they changed is saved in the first two
cases. Going over a colleague's change is then a decision, not an accident.

**On the page.** `<Latest read={…}>` reads the record and mounts the form once, from that copy.
`save.edit(path, editOf(before, after, record, TOGETHER), names)`: `before` and `after` are the request bodies for the
record as read and as typed (a field hidden for the record as read is compared with the record), and the base comes from the record itself, since a form fills in what is missing (a first
name cut from the full name).

- Values that only mean something together travel together: a name and its parts; a passport's number and dates;
  the flight, dates and season of a trip; the role and rights of an account.
- The comparison is made on what the API sends, not on the bare columns: terms, rights and flights are computed. Costs
  hidden from the person are neither compared nor shown.
- What the page checks on the whole form is checked again on the record as it will be: a programme goes on sale only
  with a departure and a price, and keeps them while it is.
- A customer's tags and notes are lists: what each person added or removed is merged, without a question.
- Who and when come from `RecordEdit`, the last change of each field, kept 30 days, with a hash of the value it left.
  A field moved by something else since (a payment, a cancellation, a flight that changes its programmes' dates) no longer
  matches: the message then only says that it changed.
- `base` is optional. Without it a change is applied as before; use it wherever the page shows the old value.

Not covered on purpose: the cells of the pilgrims' list and the rooms, which save one value at once and show the
result, and the agency's settings, which already send only what changed.
