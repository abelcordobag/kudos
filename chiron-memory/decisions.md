# decision

A choice made and the reasoning behind it — the path taken over the alternatives.

## Branded id constructors return a Result instead of throwing

- **What:** `UserId(raw)`, `KudoId(raw)` and the other constructors in `lib/core/shared/ids.ts` return `Result<Id, ValidationError>`; an empty, blank, null or undefined value is an `err`. The brand key is a non-exported `unique symbol`, so an id cannot be written as a literal or cast by naming the brand.
- **Why:** A malformed id in a request is an expected failure, and the contract says expected failures are returned, not thrown. The entry adapter maps the `Validation` tag like any other error.
- **Where:** `lib/core/shared/ids.ts`, `lib/core/shared/ids.test.ts`
- **Learned:** Entry adapters must check `.ok` before passing the id on. In tests, unwrap through a small helper rather than casting.

## Adapters of shared-kernel ports live in lib/infra/shared

- **What:** `SystemClock` is in `lib/infra/shared/`, mirroring `lib/core/shared/`. Context adapters stay in `lib/infra/<context>/`.
- **Why:** The `Clock` port belongs to no bounded context; putting its adapter inside one context would make the others depend on it.
- **Where:** `lib/infra/shared/SystemClock.ts`, `lib/infra/composition/container.ts`
- **Learned:** A future `IdentityProvider` adapter (demo login, later SSO) belongs in `lib/infra/user/` or `lib/infra/shared/`; decide when it is written.

## No row is ever deleted; db:reset recreates the SQLite file

- **What:** Nothing in the repository runs a SQL `DELETE` or Drizzle `.delete(`. Deletable entities get `deleted_at`. `npm run db:seed` only inserts and refuses (Conflict) when any table has rows; `npm run db:reset` closes the connection, deletes the SQLite file and its `-wal`/`-shm`/`-journal` files, applies the migrations and seeds. Reset is refused when `NODE_ENV=production`.
- **Why:** The project owner decided it on 2026-12-14: soft deletes are a hard rule, and resetting demo data by deleting rows would be the one exception. Removing the file keeps the rule absolute.
- **Where:** `lib/infra/composition/container.ts` (`maintenance.recreate`), `lib/infra/shared/db/seed.ts`, `lib/infra/shared/db/connection.ts` (`removeSqliteFiles`), lint block `kudos/no-hard-deletes`
- **Learned:** Redemptions, settings and recaps have no `deleted_at` because they are never deleted: rejecting a redemption is a status change and regenerating a recap overwrites it.

## The company time zone decides months and days, default America/New_York

- **What:** `APP_TIMEZONE` (IANA name, default `America/New_York`) is read by `EnvAppConfig` into the `AppConfig` port. Month and day boundaries are computed with `lib/core/shared/calendar.ts` (`startOfMonth`, `startOfDay`, `monthKey`, `dayKey`) from the Clock's instant and that zone. Timestamps are stored as UTC epoch milliseconds.
- **Why:** Decided in the allowance work order: the allowance expiry and the daily limit follow the company's calendar, not UTC or the server's local time. An instant like 03:00Z on Dec 1 is still November in New York.
- **Where:** `lib/core/shared/config.ts`, `lib/core/shared/calendar.ts`, `lib/infra/shared/EnvAppConfig.ts`, `lib/infra/shared/db/demoData.ts`
- **Learned:** `calendar.ts` uses only `Intl.DateTimeFormat`, so it stays inside the core's lint boundary. An invalid `APP_TIMEZONE` throws when the container is built.

## The people picker returns only public fields

- **What:** `ListActiveUsers` returns `UserDirectoryEntry` (id, name, avatarUrl), sorted by name, with no email and no role. It has no policy because it runs before anyone is identified. Finding a user by id goes through the IdentityProvider in the demo-login work order, not through a public use-case.
- **Why:** Project owner's decision on 2026-12-14: the picker is visible to anyone, so it must not expose private fields.
- **Where:** `lib/core/user/use-cases/ListActiveUsers.ts`, `lib/core/user/domain/user.ts`
- **Learned:** The container exposes use-cases, never repositories.

## Kudo limits are enforced atomically in the adapter; the use-case computes them

- **What:** `GiveKudo` computes the month and day windows (Clock + `APP_TIMEZONE`), reads the allowance setting and passes them with the daily cap (3) to `KudoRepository.insertWithinLimits`. `DrizzleKudoRepository` counts the pair's kudos in the day, sums the sender's points in the month and inserts in one synchronous `IMMEDIATE` transaction, returning `{ _tag: 'LimitCrossed', limit }` when a limit is crossed. The use-case maps it to `DailyLimitReachedError` or `AllowanceExceededError`.
- **Why:** The project owner's decision for WO 3 (2026-12-15): a check in the use-case followed by an insert leaves a race between them; the transaction closes it. Because the rule runs in the adapter, its cases are also tested against the Drizzle adapter, not only with fakes.
- **Where:** `lib/core/kudos/use-cases/GiveKudo.ts`, `lib/core/kudos/ports/KudoRepository.ts`, `lib/infra/kudos/DrizzleKudoRepository.ts`, `lib/infra/kudos/giveKudo.integration.test.ts`
- **Learned:** The in-memory fake (`lib/core/kudos/testing/InMemoryKudoRepository.ts`) must mirror the adapter's contract. Soft-deleted kudos do not count toward either limit. The allowance is read outside the transaction; an admin changing it at the same instant is accepted as a negligible race.

## Context-specific errors for the kudo rules

- **What:** `SelfKudoError` (`SelfKudo`) and `DailyLimitReachedError` (`DailyLimitReached`) in `lib/core/kudos/domain/errors.ts`; `AllowanceExceededError` (`AllowanceExceeded`, with `remaining`) in `lib/core/allowance/domain/errors.ts`. All extend `DomainError`.
- **Why:** The project owner chose dedicated tags so the UI can show a specific message without parsing text.
- **Where:** those files; `app/_server/actionResult.ts` passes the tag through to the UI.
- **Learned:** The `ActionResult` error never carries an Infrastructure message or cause: the UI gets a generic text.

## Placeholder IdentityProvider until the demo login

- **What:** `makeContainer()` wires `UnauthenticatedIdentityProvider` (`lib/infra/shared/`), which always returns Unauthorized. The "Demo login and app shell" work order replaces it there.
- **Why:** The project owner's decision: deny by default, and never a fixed test user, so no action can run as someone before identity exists.
- **Where:** `lib/infra/shared/UnauthenticatedIdentityProvider.ts`, `lib/infra/composition/container.ts`
- **Learned:** The container test asserts every use-case that needs a caller answers Unauthorized; it must change when the real adapter arrives.

## Monthly allowance range 0–1000

- **What:** An admin can set the allowance to a whole number from 0 to 1000. Migration `0001_allowance_range` replaced the `> 0` CHECK with `between 0 and 1000`.
- **Why:** The work order set the range (its author's assumption against typos); 0 has to be possible, and the first schema forbade it.
- **Where:** `lib/core/allowance/domain/allowance.ts`, `lib/infra/shared/db/schema.ts`, `lib/infra/shared/db/migrations/0001_allowance_range.sql`
- **Learned:** drizzle-kit rewrites a changed CHECK as a table copy (`__new_app_settings` → rename); it kept the existing row in a manual check on a seeded database.
