<!-- chiron-memory:start -->
# Project memory (chiron-memory)

This project uses chiron-memory: `chiron-memory/` holds atomic knowledge items
(decisions, conventions, gotchas) that future sessions retrieve. The
`chiron-memory` skill defines the format.

- **Before working**: search the project memory — it may already have the
  answer. Use the memory MCP tools when available (`memory_search`,
  `memory_canonical`), else `chiron-memory search "<topic>"`. Always do
  this, even when the task seems obvious.
- **When you learn something** (a decision with its why, a gotcha, a
  convention): record it in its type's file under `chiron-memory/` right then,
  in the What · Why · Where · Learned format. Don't leave it for the end.
- **Before finishing**: if you touched behavior/architecture and recorded
  nothing, record what you learned. Validate with `chiron-memory check`
  when that CLI is installed.
- Never use `chiron-memory/` as a journal or changelog — durable, reusable
  knowledge only.
<!-- chiron-memory:end -->

# Kudos

Internal web app where teammates recognize each other with kudos and points, and redeem the points they receive for rewards. Product rules live in the product brief (`kudos-brief`).

## Technology stack

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS 4. UI in English, dark by default with a light theme (see "Design").
- SQLite through Drizzle ORM (`better-sqlite3` driver). Moving to Postgres must only require new adapters and a connection change, so nothing outside `lib/infra` may know which database is used.
- Vitest for unit tests. ESLint (flat config) for lint and for the architecture boundary.
- npm. Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:mutation` (StrykerJS on the points and permission rules; not in CI).

## Architecture (non-negotiable)

**Style: Hexagonal Architecture (Ports & Adapters).** Every feature, fix, refactor and test respects this contract. It is enforced mechanically: the `kudos/core-boundary` block in `eslint.config.mjs` fails `npm run lint` when a file under `lib/core/**` imports `next`, React, Drizzle, a SQLite driver, an AI SDK, a Node built-in (`fs`, `crypto`, …) or `lib/infra/**`, or when it touches `process.env`, `fetch`, `Date.now()`, `new Date()` or `Math.random()`. If a change does not fit, the design is wrong, not the architecture. Never disable the rule with an `eslint-disable` comment.

### Layer map

```
Entry adapters      app/** (pages, server actions, route handlers)    parse → brand ids → makeContainer() → execute → map _tag
Composition root    lib/infra/composition/container.ts                the ONLY place adapters are instantiated
Application core    lib/core/<context>/{domain,ports,use-cases}       pure TypeScript
                    lib/core/shared                                   kernel: Result, errors, ids, identity, clock
Driven adapters     lib/infra/<context>/<Provider><PortName>.ts       implement a port owned by the core
```

### Bounded contexts

`kudos`, `allowance`, `rewards`, `redemption`, `recap`, `user`. Each lives under both `lib/core/<context>/` and `lib/infra/<context>/`. Adapters for ports of the shared kernel live in `lib/infra/shared/`. A new context mirrors this layout; no other layers (`services/`, `repositories/`, `helpers/`).

### Hard rules

1. **`lib/core/**` is pure.** No framework, ORM, database driver, AI SDK, HTTP, filesystem, Node `crypto`, environment variables or `lib/infra` imports. An external capability is a port.
2. **Ports are owned by the core**, in `lib/core/<context>/ports/`. Adapters depend on ports, never the reverse.
3. **Adapters live in `lib/infra/<context>/` and are named `<Provider><PortName>.ts`** (`DrizzleKudoRepository`, `RoleRedemptionPolicy`, `VercelAIRecapWriter`, `SystemClock`). The filename states the provider and the port it implements.
4. **Use-cases return `Result<T, E>`** (`lib/core/shared/result.ts`) and never throw for an expected failure. Errors extend `DomainError` (`lib/core/shared/errors.ts`) and expose a `_tag`: `Unauthorized`, `NotFound`, `Conflict`, `Validation`, `Infrastructure`, or a context-specific one. `Result` and `DomainError` are the only error contract a use-case may use. Throwing is for programmer-error invariants only. A provider 4xx is `NotFound` / `Conflict` / `Validation`, not `Infrastructure`.
5. **`makeContainer()` in `lib/infra/composition/container.ts` is the only composition site.** No adapter is constructed, and no database or SDK client is obtained, anywhere else.
6. **Authorization is always two ports, and they are the only authorization mechanism:** `IdentityProvider` (`lib/core/shared/identity.ts`: who is calling) and a per-context `Policy` (`lib/core/<context>/ports/<Context>Policy.ts`: what they may do), implemented by an adapter such as `RoleRedemptionPolicy`. Use-cases ask the policy; they never inspect a role. Role literals exist only in the `Role` object of `lib/core/shared/identity.ts`. Policies grant by listing roles, never by negation. SQLite has no row-level security, so policies are the only authorization layer and every branch of every policy is unit-tested.
7. **Branded ids** (`UserId`, `KudoId`, `RewardId`, `RedemptionId`, `RecapId` in `lib/core/shared/ids.ts`) can only be built through their constructors, and are created only in entry adapters, once, from raw input. A use-case receives them already branded and never constructs one. A driven adapter may brand values it reads back from storage.
8. **Entry adapters are thin.** They only parse input (with a schema), brand ids, call `makeContainer()`, `execute` the use-case and map `result.error._tag` to UI or HTTP. No business logic and no database calls.
9. **Time is a port.** `Date.now()` and `new Date()` are forbidden inside `lib/core`; use the `Clock` port (`lib/core/shared/clock.ts`). Month boundaries, allowance expiry and the daily limit are computed from it. Randomness, id generation and configuration are ports too.
10. **Tests mock ports, not modules.** Unit tests use hand-written fakes of port interfaces (for example `lib/core/shared/testing/FixedClock.ts`). No `vi.mock` of modules, no database client or SDK mocked to test a use-case.
11. **Read-side adapters may aggregate** several queries into one DTO; **write-side adapters do one coherent, transactional operation.**

### Playbook for any change

1. Identify the bounded context.
2. Model the change in `domain/`.
3. Express the external need as a port in `ports/`.
4. Write the use-case and its unit test, with a fake for every port.
5. Implement the adapter in `lib/infra/<context>/`; translate provider errors into domain errors.
6. Wire it in `makeContainer()`.
7. Add the thin entry adapter.
8. Run `npm run lint`, `npm run typecheck` and `npm test`.

### Where a bug gets fixed

- Wrong rule → `lib/core/<context>/domain` or `use-cases`, with a test that fails without the fix.
- Wrong query or row shape → the adapter. Port and use-case untouched.
- Wrong status code or form state → the entry adapter (usually a missing `_tag` case).
- "Just call the database from the page" → no. Add a use-case, even a one-line one.

### Reference files (imitate these)

- Kernel: `lib/core/shared/{result,errors,ids,identity,clock}.ts`
- Use-case shape and its test with fakes: `lib/core/shared/use-case.test.ts`
- Use-case (real): `lib/core/user/use-cases/ListActiveUsers.ts` and its test with a fake `UserRepository`
- Use-case with a rule that must be atomic: `lib/core/kudos/use-cases/GiveKudo.ts`. The use-case computes the limits (windows from `Clock` + `APP_TIMEZONE`, allowance, daily cap), and `DrizzleKudoRepository.insertWithinLimits` checks and inserts in one synchronous `IMMEDIATE` transaction and reports which limit was crossed; the use-case maps that to the domain error. Rules enforced inside an adapter are also tested end to end against the Drizzle adapter (`lib/infra/kudos/giveKudo.integration.test.ts`).
- Redemption rules: pure functions in `lib/core/redemption/domain/rules.ts` (`checkReservation`, `canDecide`, stock movements), run by `DrizzleRedemptionRepository` inside its `IMMEDIATE` transactions and by the in-memory fake in tests. The balance is always summed with `sumPointsTotals` (`lib/infra/redemption/pointsTotals.ts`) and checked with `availablePoints`; never a second formula. Concurrency is tested with two connections on one file (`lib/infra/redemption/redemption.integration.test.ts`).
- Policy adapter: `lib/infra/kudos/RoleKudoPolicy.ts` (a table of action → listed roles; anything else is denied) and its branch-by-branch test
- Server action: `app/actions/kudos.ts` (`'use server'`, one line per action) calling a handler in `app/_server/kudos.ts` (zod `strictObject` → brand ids → `execute` → `ActionResult` mapped by `_tag`). Handlers take the use-case as a parameter, so tests call them with real use-cases and fake ports.
- Client screen: `app/_components/wall/Wall.tsx`. The server page passes DTOs from the handlers. The client calls server actions and changes state only from their answers: after a write it re-fetches, or it applies the state the server returned (no optimistic updates). Errors are worded by `_tag` in `app/_components/wall/messages.ts`. Early form checks (`kudoForm.ts`) use the domain constants and never limits that depend on stored data. Pure helpers (messages, feed, form) are unit-tested; markup can be tested with `renderToStaticMarkup`.
- Port: `lib/core/user/ports/UserRepository.ts`
- Adapter: `lib/infra/user/DrizzleUserRepository.ts` (and its test on an in-memory SQLite database); `lib/infra/shared/SystemClock.ts`
- Composition: `lib/infra/composition/container.ts`

### Data

- Schema: `lib/infra/shared/db/schema.ts`, shared by every context's Drizzle adapters. Migrations are generated (`npm run db:generate`) and committed; never hand-written. CI fails if the schema and the migrations differ.
- Domain vocabulary (categories, points limits, reward types, redemption statuses, reactions) lives in `lib/core/<context>/domain`; the schema's CHECK constraints are built from it.
- Timestamps are UTC epoch milliseconds. Months and days are computed in the company time zone (`APP_TIMEZONE`, default `America/New_York`) with `lib/core/shared/calendar.ts`, never in UTC or server-local time.
- No balance columns: balances are recomputed from kudos and redemptions.
- No row is ever deleted. The `kudos/no-hard-deletes` lint block fails on `.delete(` and on `DELETE FROM` in `lib/infra` and `scripts`. The one approved exception is `lib/infra/demo/DrizzleDemoDataStore.ts`: the public demo's reset empties the demo tables and reinserts the seed in one `IMMEDIATE` transaction, never touching `audit_log`, `demo_state`, `recaps` or `recap_attempts` (a recap written while an LLM key was set outlives the reset). `npm run db:reset` uses that same restore (it never deletes the file, which a running app keeps locked). The seed alone only inserts into an empty database.
- Seeded people have fixed ids, so a reset puts back the same users and a session from before it still resolves.
- Adapter tests run on `inMemoryDatabase()` (`lib/infra/shared/db/testing/`), injected through the adapter's constructor.
- `container.maintenance` (migrate, seed, recreate) is for the `npm run db:*` scripts only; lint forbids it in `app/`.
- better-sqlite3 transactions are synchronous: no `async`/`await` inside a `db.transaction` callback. Transactions that check and then write use `{ behavior: 'immediate' }`.

### Audit trail (every write)

- **Every write use-case receives the `AuditLog` port (`lib/core/shared/audit.ts`) and records each attempt, successful or rejected**: actor (null when nobody is identified), action, target id, outcome (`ok` or the error `_tag`) and time from the `Clock`. A new write (redeem, approve, reject, reward changes…) adds its action to `AuditAction`, records it, and tests it with `InMemoryAuditLog`. A write without an audit entry is a bug.
- Ids and tags only: never kudo text or other user-written content, never secrets.
- `DrizzleAuditLog` (`lib/infra/shared/`) adds `ip_hash`: HMAC-SHA256 of the last `x-forwarded-for` value with `AUDIT_IP_SALT`. The raw IP is never stored or logged; without the salt the hash is null.
- Recording never fails the action: a failed write is logged (action and error name only) and the use-case returns its own result.
- `audit_log` has no foreign keys, survives the demo reset and is never shown in the UI.

### Startup and the public demo

- `instrumentation.ts` `register()` (Node.js runtime only, never during `next build`) calls `startServer()` in `lib/infra/composition/startup.ts`: migrations, seed when empty, warnings by variable name, and the demo-reset tick (once per process, kept on `globalThis`). `next build` never opens the database.
- `RunDemoResetIfDue` (`lib/core/demo`) restores the seed every `DEMO_RESET_INTERVAL_HOURS`, counted from `demo_state`; unset means never. It also restores at the first tick after boot when `demo_state.seed_version` differs from `DEMO_SEED_VERSION` (`lib/infra/shared/db/demoData.ts`). **Any change to the seed bumps `DEMO_SEED_VERSION`**; the fingerprint test in `seed.test.ts` fails until it does. It has no endpoint or button.
- `GET /healthz` answers 200 only when the database answers (`CheckHealth`).
- `DemoBanner` is on `/login` and in the `(app)` layout, always visible.

### Identity: the demo login

- `DemoIdentityProvider` (`lib/infra/user/`) implements both `IdentityProvider` and the `SessionStore` port. The cookie `kudos_session` is `<base64url id>.<expiry ms from the Clock>.<HMAC-SHA256 with SESSION_SECRET>`, httpOnly, `SameSite=Lax`, 7 days. It carries no role: the role is read with `UserRepository.findById` on every request, so soft-deleted or unknown users are Unauthorized even with a valid cookie. Without a `SESSION_SECRET` of 32+ characters it fails closed. Swapping to SSO is a change in `makeContainer()` only.
- Cookies are reached through `CookieJar` (`lib/infra/shared/`, `NextCookieJar` in the app, `InMemoryCookieJar` in tests). Never call `next/headers` from `lib/core`.
- Protected pages live in `app/(app)/`. The layout and every page call `requireSignedIn()` (`app/_shell/currentUser.ts`). The admin page also runs `CanAccessAdmin` itself, because hiding the link is not protection.
- Use-cases without a caller check run before anyone is identified, and are only these: `LogIn`, `ListActiveUsers` (the player select: id, name and `canAdminister`, a flag the `UserPolicy` computes, never the role or the email) and the welcome page's public reads `GetGameRules`, `GetLatestKudo`, `ListTopReceivers` and `ListRewardCatalog`. A public read returns only data the demo already shows everyone and nothing about the viewer. Anything else asks identity and a policy. Logout is a form POST (server action), never a GET link.
- Never replace the identity adapter with a fixed test user.

## Design ("Kudos by Taller")

- The approved designs are in `docs/design/` (welcome, wall, give-kudos, profile, rewards, admin, recap). They are references for layout, copy, colors and states; rebuild them with the app's components, never paste their markup. Their levels, badges and numbers are illustrative: every number on screen comes from a use-case.
- **Colors exist only as tokens in `app/globals.css`**: `--k-*` variables per theme (`:root`/`[data-theme=dark]` and `[data-theme=light]`) exposed as Tailwind utilities (`bg-surface`, `text-muted`, `border-line`, `text-accent-text`, `text-xp`…). The `kudos/app-entry-syntax` lint block fails on hex, `rgb()`/`hsl()`, Tailwind palette classes (`bg-slate-…`, `text-white`) and named colors in inline styles anywhere in `app/`. Use `currentColor` in SVG and `var(--k-…)` when a style needs a value. A new color is a new token in both themes.
- Text tokens keep at least 4.5:1 in both themes (icons 3:1); `app/tokens.test.ts` checks every pair from `globals.css`. Teal and red have darker text variants in light (`accent-text`, `xp`).
- Dark is the default: `<html data-theme>` is `dark` unless the `theme` cookie says `light`.
- Fonts come from `next/font` (`app/fonts.ts`): DM Sans (body, `font-sans`), Michroma (titles, `font-display`), Silkscreen (small labels, the `pixel` utility). They are self-hosted at build time and have system fallbacks.
- The Taller mark is `app/_components/TallerMark.tsx` (`Brand` adds "Kudos by Taller"). Icons are stroke SVGs in `app/_components/icons.tsx`; a control that holds an icon carries the accessible name.
- The public-demo banner keeps its wording; only its style follows the design.

## Quality and security

- **Every rule is validated on the server**, inside the use-case. UI validation is for usability only.
- **Point movements run in a transaction.** Give kudo, reserve, approve and reject each run inside one transaction, so a balance never goes negative and points cannot be double-spent.
- **Deletes are soft deletes.** Reads filter deleted rows out explicitly.
- **Point rules and policies require unit tests**, branch by branch: the allowance and its expiry, self-kudos, the daily limit, reserve/approve/reject, and every policy. A change to the redemption or rewards rules runs `npm run test:mutation` and reports the score in its PR; `lib/core/redemption` and `lib/core/rewards` stay at 100%.
- Inputs are validated with a schema at the entry adapter. Use-cases accept an explicit whitelist of fields; request input is never spread into a write.
- Deny by default. A capability is granted by listing who has it.
- No secrets in the repository. `.env.example` lists variable names only and `.env` is git-ignored. Environment variables, including the LLM key, are read only inside an adapter.
- Nothing secret or personal in logs or in errors shown to users.
- Kudo messages are untrusted text: escaped on render, and passed to the LLM as delimited data, never as instructions.
- A bug fix ships with a test that fails without the fix.

## Delivery

One branch per work item, cut from `main`. `npm run lint`, `npm run typecheck` and `npm test` green before a PR (CI runs them on every push and pull request); `npm run build` before merging to `main`. Schema migrations are applied before the code that needs them and stay backward compatible with the code already running.
