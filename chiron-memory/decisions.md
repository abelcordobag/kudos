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

## Demo session: signed cookie with expiry, role read from the database

- **What:** `DemoIdentityProvider` writes `kudos_session = <base64url user id>.<expiry ms>.<HMAC-SHA256>` (httpOnly, SameSite=Lax, Secure in production, 7 days). The expiry comes from the Clock and is signed, so the server rejects an expired cookie. On every request it verifies the signature and expiry, then reads the user and role with `UserRepository.findById`. Without a `SESSION_SECRET` of 32+ characters it fails closed: nobody is identified, and login answers Infrastructure.
- **Why:** The project owner's decisions for WO 5 (2026-12-15). `maxAge` is only honored by the browser, so a copied cookie without a signed expiry would be valid forever. The role is not stored in the cookie, so a role change or soft delete takes effect at once. There is no default secret in the repository.
- **Where:** `lib/infra/user/DemoIdentityProvider.ts`, `lib/core/user/ports/SessionStore.ts`, `lib/infra/composition/container.ts`
- **Learned:** Compare the signature as text, not as decoded bytes. Base64url decoding accepts several spellings of the last character, so a byte comparison accepts a modified cookie. A test covers it.

## App shell: protection in the layout and each page, not in proxy.ts

- **What:** Protected routes live in the `app/(app)/` group. The layout and every page call `requireSignedIn()`, which runs `GetCurrentUser` once per request through React `cache`; Unauthorized redirects to `/login`. `/admin` also runs `CanAccessAdmin` in its own page and shows "Not authorized" with status 200, without the experimental `forbidden()`.
- **Why:** The project owner's choice. The proxy would have to open SQLite to validate the user, and server actions go through use-cases that reject on their own. Hiding the Admin link is only convenience.
- **Where:** `app/(app)/layout.tsx`, `app/_shell/currentUser.ts`, `app/(app)/admin/page.tsx`, `app/_server/session.ts`
- **Learned:** Layouts do not re-run on client navigation, so a page that needs protection must check on its own.

## Theme in a plain cookie read by the root layout

- **What:** The light/dark choice is a `theme` cookie (not httpOnly, unrelated to the session). The root layout reads it and sets `data-theme` on `<html>`. Without a choice it follows the system.
- **Why:** The project owner's choice: no flash on reload, unlike localStorage.
- **Where:** `app/layout.tsx`, `app/_components/ThemeToggle.tsx`, `app/globals.css`
- **Learned:** The toggle uses `useSyncExternalStore`; the React hooks lint rule rejects `setState` inside `useEffect`. Reading cookies in the root layout makes every route dynamic.

## Wall: server-rendered first page, client state changed only by server answers

- **What:** `app/(app)/page.tsx` loads the first page (20), the remaining allowance and the recipients through the handlers, then passes DTOs to the client `Wall`. After giving a kudo, the Wall fetches the first page and the allowance again. A reaction applies the `active` the server returned. Nothing is optimistic. The filter is `?category=`, parsed by `wallCategory()` against the domain list (unknown → All), and the Wall is keyed by category so its state resets.
- **Why:** The project owner's decisions for WO 6 (2026-12-15). No rule is duplicated in the UI: limits are rejected by the server and the UI words the `_tag`.
- **Where:** `app/(app)/page.tsx`, `app/_components/wall/`, `app/_server/kudos.ts`
- **Learned:** `ListKudoRecipients` (kudos context, policy `give`) excludes the caller and soft-deleted users on the server; the picker never filters on its own. Kudo dates are formatted in `APP_TIMEZONE` (from `container.config`) so server and client render the same text, with no hydration mismatch.

## Confetti without a dependency

- **What:** `Confetti.tsx` shows about 40 CSS-animated pieces for 1.8 s per burst. It shows nothing when `prefers-reduced-motion: reduce` is set, checked in JavaScript and in CSS.
- **Why:** The project owner chose no new dependency.
- **Where:** `app/_components/wall/Confetti.tsx`, `app/globals.css`
- **Learned:** Rendering has `data-testid="confetti"`, so a browser test can see that it played.

## Audit trail: one port, every write, never blocking

- **What:** `AuditLog` (`lib/core/shared/audit.ts`) is injected into every write use-case. Each attempt, accepted or rejected, records actor (null when nobody is identified), action, target id, outcome (`ok` or the error `_tag`) and time from the Clock. `DrizzleAuditLog` adds `ip_hash` = HMAC-SHA256 of the last `x-forwarded-for` value with `AUDIT_IP_SALT`. If a write fails, the adapter logs the action and error name and the use-case still returns its result.
- **Why:** The public demo lets anyone act as anyone, including the admin, so every action must be traceable. Rejected attempts matter as much as accepted ones. The raw IP is personal data, so only a salted hash is kept, and it is stable for one client. Abel decided that a failing audit must not undo or block the action.
- **Where:** `lib/core/shared/audit.ts`, `lib/infra/shared/DrizzleAuditLog.ts`, `lib/infra/shared/NextClientIp.ts`, the `audit_log` table (no FKs, CHECK on the action list)
- **Learned:** Use-cases wrap their body in a private method and audit the Result once in `execute`, so every early return is covered. Ids and tags only, never kudo text. LogOut never fails on an invalid session: it clears the cookie and audits with actor null.

## Demo reset: transactional restore, fixed user ids

- **What:** `RunDemoResetIfDue` (`lib/core/demo`) restores the seed every `DEMO_RESET_INTERVAL_HOURS`, counted from `demo_state.last_reset_at`. The first tick only sets the baseline; unset means never. `DrizzleDemoDataStore.restoreSeed` empties the demo tables and reinserts the seed in one IMMEDIATE transaction, leaving `audit_log` and `demo_state` alone. It is the only file exempt from `kudos/no-hard-deletes`. `db:reset` uses the same restore.
- **Why:** A running app keeps the SQLite file locked (EPERM on Windows), so deleting the file is not possible. Fixed seeded user ids (`00000000-0000-4000-8000-0000000000NN`) mean a session from before a reset still resolves to its user, never an error page. Counting from storage means restarts neither skip nor repeat a reset.
- **Where:** `lib/core/demo/`, `lib/infra/demo/DrizzleDemoDataStore.ts`, `lib/infra/shared/db/demoData.ts`, `eslint.config.mjs` (the `ignores` of no-hard-deletes)
- **Learned:** This is the approved hard-delete exception, and it covers demo data only. No endpoint or button triggers it; only the startup tick does, through `container.maintenance`.

## Railway: Railpack on Node 22, single replica

- **What:** Railway builds with Railpack, its default builder. It takes Node 22 from `engines.node: "22.x"`, which comes before `.nvmrc` in Railpack's order. CI runs on 22 too. `railway.json` sets `npm run build`, `npm run start`, the `/healthz` health check and ON_FAILURE restarts. The volume is at `/data`, with `DATABASE_PATH=/data/kudos.db`.
- **Why:** better-sqlite3 13 is Node-API and ships prebuilt `linux-x64` binaries inside the npm package (`gypfile: false`, no install script), so nothing compiles on the builder. Pinning the version keeps what CI tests identical to what is deployed.
- **Where:** `package.json`, `.nvmrc`, `railway.json`, `.github/workflows/ci.yml`, README "Deploy"
- **Learned:** Locally on Node 24, `npm ci` prints an EBADENGINE warning; it is harmless.

## Design tokens are the only colors, enforced by lint

- **What:** All colors are `--k-*` variables in `app/globals.css`, one block per theme, exposed as Tailwind utilities through `@theme inline` (`bg-surface`, `text-muted`, `text-accent-text`, `text-xp`…). The `kudos/app-entry-syntax` lint block fails on hex, `rgb()`/`hsl()`, Tailwind palette classes and named colors in inline styles in `app/`. `app/tokens.test.ts` reads the CSS and checks text pairs for 4.5:1 and icons for 3:1 in both themes. Dark is the default.
- **Why:** The approved "Kudos by Taller" design (`docs/design/`) needs one palette for every screen, and later work orders apply it too. Abel asked that the rule leave no way around it through inline styles. Taller teal #2BB7AC and red #FF4040 fail 4.5:1 on white, so the light theme has darker text variants (`accent-text` #0A6E67, `xp` #C42121) and a darker teal fill (#189389).
- **Where:** `app/globals.css`, `eslint.config.mjs` (`TOKENS_ONLY_SELECTORS`), `app/tokens.test.ts`, CLAUDE.md "Design"
- **Learned:** ESLint keeps only the last config of `no-restricted-syntax` for a file, so every `app/` selector lives in one block. When a style needs a color value, use `var(--k-…)`: the `--color-*` names from `@theme inline` are not emitted as variables.

## Public reads for the welcome page; the picker flag comes from the policy

- **What:** `GetGameRules`, `GetLatestKudo`, `ListTopReceivers` and `ListRewardCatalog` run with no caller and return only data the demo already shows everyone, never anything about the viewer. `ListActiveUsers` returns `PlayerEntry` (id, name, `canAdminister`), where `canAdminister` is `UserPolicy.can(user, 'accessAdmin')`, never the role.
- **Why:** The welcome page shows them before sign-in. Abel wanted the HR admin tagged in Player select, but not the raw role.
- **Where:** `lib/core/{allowance,kudos,rewards}/use-cases/`, `lib/core/user/use-cases/ListActiveUsers.ts`, `app/_server/welcome.ts`
- **Learned:** These are the only use-cases without a caller check, apart from LogIn, and CLAUDE.md lists them. A new one needs the same justification.

## Points balance lives in redemption, read-only for now

- **What:** `availablePoints` (`received − reserved − spent`) is in `lib/core/redemption/domain/points.ts`, and `PointsLedger` sums it from kudos and redemptions. `GetMyPoints` asks `RedemptionPolicy.readOwnPoints`. The shell shows "received" as XP; the Wall shows "available" as XP to spend.
- **Why:** The design needs the numbers before the redemption work order exists. The formula has to live in one place, so that order extends these names (adding request, approve and reject to the policy, and the transactional writes next to the ledger) instead of duplicating them.
- **Where:** `lib/core/redemption/`, `lib/infra/redemption/`
- **Learned:** Received points never expire and count all time; the monthly allowance is a separate number.

## Redemption rules: pure domain functions run inside the adapter's transaction

- **What:** `checkReservation`, `canDecide`, `stockAfterReserve` and `stockAfterRejection` live in `lib/core/redemption/domain/rules.ts`. `DrizzleRedemptionRepository.reserve` and `decide` read the reward and the person's totals, apply the rule and write, all in one IMMEDIATE transaction. They report a refusal reason (`ReserveRefused` / `DecideRefused`), and the use-case maps it to `InsufficientBalance`, `Conflict` or `NotFound`. The in-memory fake runs the same functions.
- **Why:** If the balance were checked in the use-case and the write done later, two concurrent requests would both pass the check. Keeping the rule pure keeps it in the core, where it is unit-tested and mutation-tested at 100%. The transaction keeps the check and the write on the same data. A request freezes the reward's cost in `redemptions.points`; a stocked reward loses a unit on request and gets it back only on rejection.
- **Where:** `lib/core/redemption/domain/rules.ts`, `lib/core/redemption/ports/RedemptionRepository.ts`, `lib/infra/redemption/DrizzleRedemptionRepository.ts`, `lib/infra/redemption/pointsTotals.ts`
- **Learned:** A test that sends `Promise.all` requests over two connections fails if the balance is read outside the transaction; this was checked by moving the read out. Within one process, removing `behavior: 'immediate'` cannot be detected, because SQLite serializes writers and a stale deferred transaction fails with SQLITE_BUSY rather than double-spending.

## Reward fields: unknown keys are ignored, not refused

- **What:** The reward create and update schemas use `z.object`, which strips unknown keys, instead of `strictObject`. `validateRewardFields` copies only name, description, cost, type, stock and active, and the adapter's `pick` writes only those columns.
- **Why:** The rewards work order says "any other field in the input is ignored". Every other action refuses unknown keys with Validation.
- **Where:** `app/_server/rewards.ts`, `lib/core/rewards/domain/reward.ts`, `lib/infra/rewards/DrizzleRewardRepository.ts`
- **Learned:** The caller never sets the label. Since the Admin work order, `CreateReward` sets the example label itself (see "The server sets the example label on new rewards").

## The admin's pending list carries each requester's available XP, computed in the use-case

- **What:** `ListPendingRedemptions` returns `PendingRedemption { request, requesterAvailable }`. It reads `PointsLedger.totalsFor` once per requester and applies `availablePoints`. The admin card uses it: "has N XP besides this request".
- **Why:** The balance formula must live only in `redemption/domain/points.ts`. Doing it in the use-case keeps `RedemptionRepository.listPending` unchanged.
- **Where:** `lib/core/redemption/use-cases/ListPendingRedemptions.ts`, `app/_server/redemption.ts` (`PendingRedemptionDto`)
- **Learned:** Ask for a read-side figure from an existing port plus the domain function before adding SQL to an adapter.

## The server sets the example label on new rewards

- **What:** `CreateReward` passes `EXAMPLE_REWARD_LABEL` to `RewardRepository.create(fields, label, at)`. The caller can never set a label, and `update` keeps the existing one.
- **Why:** The brief says the catalog must never read as a promise, so every reward created from Admin is framed as an example.
- **Where:** `lib/core/rewards/use-cases/CreateReward.ts`, `lib/infra/rewards/DrizzleRewardRepository.ts`

## A member's own requests live on /profile

- **What:** `/profile` shows "My requests": status chip and HR's note, rendered as text. Abel chose this on 2026-12-15 so that a requester sees Approved or Rejected. The profile work order put the two balances (`Balances.tsx`) and the kudos history (`KudoList.tsx`) around it.
- **Where:** `app/(app)/profile/page.tsx`, `app/_components/profile/`

## "My kudos" is a side, never a person id

- **What:** `ListKudos` takes `mine: 'received' | 'given'` and turns it into `receiverId`/`senderId` = the caller's id from the `IdentityProvider`. The action's `strictObject` refuses `receiverId`, `senderId` or any other person id.
- **Why:** The profile shows only the caller's own data; accepting a person id would let anyone read someone else's history and would need a new policy rule.
- **Where:** `lib/core/kudos/use-cases/ListKudos.ts`, `app/_server/kudos.ts`, `lib/infra/kudos/DrizzleKudoRepository.ts`
- **Learned:** To scope a read to "me", add a side or a flag to the input and fill the id in the use-case; the repository query may take the id, the action may not.

## The recap's numbers come from the core; the LLM only writes prose

- **What:** `computeStats` (lib/core/recap/domain) computes tiles, weeks (days 1–7, 8–14, … in the company zone), points per category, top categories and who helped the most different people from the active kudos on every view. The writer gets them as data and returns highlights and quote texts; `chooseQuotes` keeps only exact stored messages and fills up to 3 with the most reacted ones.
- **Why:** The work order forbids the model from computing numbers, and quotes must match stored kudos word for word.
- **Where:** `lib/core/recap/domain/recap.ts`, `prompt.ts`
- **Learned:** Validate model output against your own data in the core; never trust a quote or a figure from the model.

## Recap spend guard: claim a writer slot before calling

- **What:** `RecapRepository.claimWriterSlot(month, at, blockedAfter)` checks and records the month's last writer call in one IMMEDIATE transaction before the call; the core computes `blockedAfter = now − 10 min` from the Clock. A failed call counts. First generation on view (members too) and Regenerate (admins) share it.
- **Why:** On the public demo anyone can be admin; at most one LLM call per month every 10 minutes, even with concurrent clicks or a failing provider.
- **Where:** `lib/core/recap/use-cases/writeSummary.ts`, `lib/infra/recap/DrizzleRecapRepository.ts`
- **Learned:** A cooldown that records only successes lets a broken provider be hammered.

## Recaps outlive the demo reset

- **What:** `recaps` (no foreign key to users since migration 0004) and `recap_attempts` are not in the demo reset's table list. Stats and charts stay live; only the written summary is kept.
- **Why:** The public demo runs without an LLM key: the key is set once to write the month's summary and removed.
- **Where:** `lib/infra/demo/DrizzleDemoDataStore.ts`, `lib/infra/shared/db/schema.ts`

## LLM_PROVIDER=fake selects a local template writer

- **What:** `TemplateRecapWriter` writes sentences from the prompt's statistics with no network. `EnvRecapWriterSettings` is the only reader of `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`; `makeContainer()` picks Vercel AI + Anthropic, the template writer, or `UnconfiguredRecapWriter`.
- **Why:** The recap must be verifiable end to end without a key and without real LLM calls.
- **Where:** `lib/infra/recap/`, `lib/infra/composition/container.ts`

## The demo seed spans two months to reach the dearer rewards

- **What:** `demoData.ts` holds a fixed kudo list: 24 kudos last month and 30 this month. Amara ends with 505 XP, Sofia and Mia with 305, everyone else with 60 or less. Every sender stays within 100 a month, keeps at least 40 to give this month, and no pair repeats within a month.
- **Why:** 12 people × 100 points allow at most 1200 points in one month. Reaching 500 + 300 + 300 in a single month would leave nobody points to give. XP never expires, so last month's kudos count.
- **Where:** `lib/infra/shared/db/demoData.ts`, `lib/infra/shared/db/seed.test.ts`

## A changed seed is restored at boot, keyed by DEMO_SEED_VERSION

- **What:** `demo_state.seed_version` stores the seed version the data was built from. `RunDemoResetIfDue` restores at once when it differs from the store's `seedVersion`; otherwise it waits for the interval. The baseline and every restore record the current version. Data stored before versions existed (null) counts as different. A fingerprint test in `seed.test.ts` fails when the seed changes without a bump.
- **Why:** A deploy that changes the seed must show it on Railway right after boot, not up to 6 hours later. Only demo data is at stake.
- **Where:** `lib/core/demo/use-cases/RunDemoResetIfDue.ts`, `lib/infra/demo/DrizzleDemoDataStore.ts`, `lib/infra/shared/db/demoData.ts`, migration 0005
- **Learned:** With the reset disabled (`DEMO_RESET_INTERVAL_HOURS` unset, e.g. local dev), a version change does nothing; run `npm run db:reset`.
