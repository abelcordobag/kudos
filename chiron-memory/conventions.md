# convention

A rule the codebase follows — naming, patterns, and where things live.

## Test fakes of ports live in a testing folder next to the port

- **What:** Reusable hand-written fakes go in `lib/core/<context>/testing/` (for the kernel, `lib/core/shared/testing/FixedClock.ts`). One-off fakes are plain objects inside the test file. `vi.mock` of modules is not used.
- **Why:** "Tests mock ports, not modules" is part of the architecture contract; a shared fake keeps time-dependent tests (month boundary, daily limit) consistent.
- **Where:** `lib/core/shared/testing/FixedClock.ts`, `lib/core/shared/use-case.test.ts`
- **Learned:** `lib/core/shared/use-case.test.ts` holds a sample use-case that shows the full shape (identity, policy, validation, clock, `err` instead of throw); imitate it for real use-cases.

## Adapter tests use an in-memory SQLite database with the real migrations

- **What:** Drizzle adapters are tested against `inMemoryDatabase()` from `lib/infra/shared/db/testing/`, which opens `:memory:` and applies the committed migrations. It is passed to the adapter's constructor. No module is mocked.
- **Why:** It exercises the real SQL, constraints and soft-delete filters, and it fails if a migration is missing.
- **Where:** `lib/infra/shared/db/testing/inMemoryDatabase.ts`, `lib/infra/user/DrizzleUserRepository.test.ts`, `lib/infra/shared/db/seed.test.ts`
- **Learned:** Seed tests use `FixedClock` instants that sit on month edges in New York (00:30 on day 1; 22:00 on the last day, which is already the next month in UTC).

## Server actions: one-line action, pure handler, ActionResult

- **What:** `app/actions/<context>.ts` has `'use server'` and only calls `handleX(makeContainer().useCase, input)`. The handler in `app/_server/<context>.ts` parses with a zod `strictObject` (shape only; rules stay in the use-case), brands ids, executes and returns `ActionResult` (`{ ok, data }` or `{ ok: false, error: { tag, message, field? } }`). Dates leave as ISO strings; feed cursors are `"<epoch ms>_<kudo id>"`.
- **Why:** Keeps entry adapters thin and testable: handler tests call real use-cases with fake ports, including input the UI would never send.
- **Where:** `app/actions/`, `app/_server/`, `app/_server/actionResult.ts`
- **Learned:** `strictObject` rejects extra keys such as a `senderId`; `fromZod` names that key as the field. `app/` tests cannot import `lib/infra` (lint), so they use fakes from `lib/core/*/testing/`.
