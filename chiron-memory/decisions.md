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
