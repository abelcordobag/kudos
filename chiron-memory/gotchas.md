# gotcha

A non-obvious pitfall or trap, learned the hard way.

## Text replacements in tracked files must handle CRLF

- **What:** Files checked out by git on this Windows machine have CRLF line endings (`core.autocrlf`), while files written by the agent have LF. A scripted replace that searches for a multi-line string with `\n` silently does nothing on a CRLF file.
- **Why:** It happened while editing `eslint.config.mjs`: two lint blocks were defined but never registered, and only the unused-variable warning revealed it.
- **Where:** any tracked file, e.g. `eslint.config.mjs`, `CLAUDE.md`
- **Learned:** Use the Edit tool, or normalize line endings before replacing, and check that the replacement actually changed the file.

## better-sqlite3 transactions are synchronous

- **What:** A Drizzle `db.transaction` callback on better-sqlite3 must not be `async` or `await` anything: the transaction commits when the callback returns, before awaited work runs. Ports are async, so a use-case cannot run inside the transaction; put the atomic check-and-write in one adapter method.
- **Why:** Otherwise a "transaction" protects nothing and limits can be double-spent.
- **Where:** `lib/infra/kudos/DrizzleKudoRepository.ts`, `lib/infra/kudos/DrizzleReactionRepository.ts`
- **Learned:** Use `{ behavior: 'immediate' }` for check-then-write so the write lock is taken before the reads. Within one process calls are serialized anyway; across connections the second one waits (busy timeout) and then sees the committed rows. `SqliteConnection.sqlite` exposes the raw handle for tests that need to hold a lock.

## The no-hard-deletes lint rule also matches cookie deletion

- **What:** `kudos/no-hard-deletes` fails on any `.delete(` in `lib/infra`, including `cookies().delete()`. To end a session, write the cookie with an empty value and `maxAge: 0`.
- **Why:** The rule matches the text, not database calls.
- **Where:** `lib/infra/user/DemoIdentityProvider.ts` (`end()`), `eslint.config.mjs`
- **Learned:** Do not weaken the rule for this; expiring the cookie is equivalent and works in every browser.

## Smoke-testing server actions with curl

- **What:** A form whose action is a server action can be posted without JavaScript. Take the hidden `$ACTION_REF_1`, `$ACTION_1:0`, `$ACTION_1:1` and `$ACTION_KEY` fields (forms using useActionState) or `$ACTION_ID_<id>` (plain form actions) from the rendered page, and post them as multipart with the form fields.
- **Why:** It lets you check login, logout and redirects against `next start` without a browser.
- **Where:** `app/login/LoginForm.tsx`, the logout form in `app/(app)/layout.tsx`
- **Learned:** In production the session cookie is Secure, so curl over http does not send it back from a cookie jar: pass it with `-H "Cookie: ..."`. Stopping the background `npx next start` task does not stop the node child process; stop it by the PID listening on the port.

## A dialog that keeps its draft must drop old messages on close

- **What:** The Give kudos dialog keeps what was typed when it closes, so an accidental Escape loses nothing, but it must clear field errors and the server's last answer. Otherwise reopening it greets the next attempt with a stale error, such as "Not enough allowance".
- **Why:** Found by /verify-web during WO 6. A browser test that reopened the dialog, still holding the previous draft, sent a real kudo and showed the old alert.
- **Where:** `app/_components/wall/GiveKudoDialog.tsx` (`close`)
- **Learned:** Browser tests of forms must clear every field they rely on; never assume a form opens empty. Components have no DOM test environment (Vitest runs in node), so this behavior is covered by the browser journey, not by a unit test.

## Running /verify-web here

- **What:** Playwright is not a project dependency. Install it in a scratch folder (`npm i playwright`, then `npx playwright install chromium`) and run the driver from there against `next start -H 127.0.0.1` on a scratch `DATABASE_PATH` reset with `db:reset`, with `SESSION_SECRET` set.
- **Why:** Keeps `package.json` free of test-only tools. The helpers resolve `playwright` from the current directory.
- **Where:** `~/.claude/skills/verify-web/helpers.mjs`
- **Learned:** `db:reset` restores the seed in one transaction, so it can run while the server is up. "Something went wrong" is both an error marker and our generic UI text, so a step fails if the app shows it.

## next build must never open the database

- **What:** Migrations, the seed and the demo-reset tick run only from `instrumentation.ts` `register()`, when `NEXT_RUNTIME === 'nodejs'` and `NEXT_PHASE !== 'phase-production-build'`, through a dynamic import of `lib/infra/composition/startup.ts`. Route handlers that read the database at request time export `dynamic = 'force-dynamic'` (`/healthz`), or the build would prerender them.
- **Why:** On Railway the volume is mounted only at runtime, so a build that opens `DATABASE_PATH` would fail or write to the image.
- **Where:** `instrumentation.ts`, `lib/infra/composition/startup.ts`, `app/healthz/route.ts`
- **Learned:** Prove it with `npm run build` with `DATABASE_PATH` unset: `readDatabasePath()` throws, so any build-time open fails loudly. The tick is kept on `globalThis`, so a dev reload does not start a second one.

## tsx scripts cannot use top-level await

- **What:** The `db:*` scripts run with tsx, which emits CommonJS here (the package has no `"type": "module"`). A top-level `await` fails at start with "Top-level await is currently not supported with the cjs output format". Chain with `.then`.
- **Why:** Typecheck and lint accept it, so only running the script shows the error.
- **Where:** `scripts/db-reset.ts`
- **Learned:** Run every script you change once for real; no test imports the scripts.

## The ':memory:' database is shared by every makeContainer() in a test file

- **What:** The connection is cached on `globalThis` by path, so all containers built with `DATABASE_PATH=':memory:'` in one Vitest file share one database. A test that seeds an empty database must run before tests that leave data.
- **Why:** The cache keeps one connection per process, as Next.js dev reloads need.
- **Where:** `lib/infra/composition/container.ts` (`holder.__kudosSqlite`), `container.test.ts`
- **Learned:** Adapter tests should use `inMemoryDatabase()` instead, which is never shared.

## Prettier is not a project tool

- **What:** The repo has no Prettier and no config. `npx prettier` downloads it and reformats files with its defaults (double quotes, semicolons), which breaks the repo's style. Lint is the only formatter check.
- **Why:** It happened during the Railway work order and had to be reverted by hand.
- **Where:** `package.json` (no prettier), `eslint.config.mjs`
- **Learned:** Don't run formatters the project doesn't declare.

## 'use client' modules export references, not values

- **What:** A constant exported from a `'use client'` file and imported by a server component arrives as a client reference, not as the value.
- **Why:** In RSC, every export of a client module becomes a reference.
- **Where:** `WALL_TOP_RECEIVERS` lives in `app/_components/wall/TopReceivers.tsx` (no directive) and not in `Wall.tsx`.
- **Learned:** Put shared constants in modules without `'use client'`.

## A stopped background `next start` can keep its port

- **What:** Stopping the background shell task can leave the `next start` node process alive on its port. The next server then fails with EADDRINUSE, and the old one serves HTML that points to CSS chunks from a previous build, so the page renders unstyled.
- **Why:** On Windows the shell dies but its child node process does not.
- **Where:** local `/verify-web` runs
- **Learned:** After stopping, check the port and stop the `next start` process listening on it before starting again.

## A new AuditAction needs a generated migration

- **What:** The `audit_log_action_ck` CHECK is built from `Object.values(AuditAction)`, so adding an action changes the schema. Run `npm run db:generate`. On SQLite, drizzle rebuilds `audit_log` by copying its rows; the change is backward compatible with code already running.
- **Why:** Without the migration, the new action's audit insert fails the CHECK. The failure is only logged (audit never blocks), so the entry is lost silently.
- **Where:** `lib/infra/shared/db/schema.ts` (`auditLog`), `lib/infra/shared/db/migrations/0003_*`
- **Learned:** CI's schema-versus-migrations check catches a missing migration.

## Stryker survivors that are not gaps

- **What:** In the redemption adapter, `npm run test:mutation` leaves three kinds of mutant alive:
  - the guards that throw `CorruptRow`;
  - the Infrastructure messages;
  - `behavior: 'immediate'`, which cannot be detected within one process.

  The core and both policies are at 100%.
- **Why:** Writing a corrupt row to kill these would require bypassing the schema's CHECK constraints.
- **Where:** `stryker.config.mjs`, `reports/mutation/` (git-ignored)
- **Learned:** Before calling a survivor equivalent, check that the test data can tell it apart. Equal seed and request timestamps, or rows inserted in the expected order, hid two real gaps.

## An sr-only header inside a scrolling table widens the page

- **What:** A `sr-only` span (`position: absolute`) in a `<th>` escapes an `overflow-x-auto` wrapper that is not positioned. It is placed against the page, so the page gets a horizontal scroll at 375 px even though the table itself scrolls inside its box.
- **Why:** An absolutely positioned element is clipped only by an overflow ancestor that is also its containing block.
- **Where:** `app/_components/admin/RewardsAdmin.tsx`, `app/_components/profile/MyRequests.tsx`
- **Learned:** Give every scrolling table wrapper `relative`. When `scrollWidth > clientWidth`, list the elements whose right edge passes the viewport to find the cause.

## Run /verify-web against `next start`, not `next dev`

- **What:** Against `next dev`, journeys failed at random: the server recompiled after an edit, and clicks landed before hydration and were lost. The same journeys passed 18/18 against `npm run build` + `next start`.
- **Why:** Dev mode compiles routes on first request and reloads after file changes.
- **Where:** local `/verify-web` runs
- **Learned:** Build, start, reset the seed, then drive. A click right after a reload can still beat hydration, so wait for `load` and retry once when no answer comes.

## The local .env may carry a real LLM key: override it in the process for verification

- **What:** The worktree's git-ignored `.env` had `LLM_PROVIDER=anthropic` and a key. `next start` with `LLM_PROVIDER=fake LLM_API_KEY=` (or both empty) in the process wins over `.env`, even with empty values; the startup log line names the writer in use.
- **Why:** A verify run against `.env` as is would call the real model and spend money.
- **Where:** local `/verify-web` runs of `/recap`
- **Learned:** Before verifying anything that can call a paid API, read the startup log line that says which writer is active.

## useRouter breaks renderToStaticMarkup tests of a screen

- **What:** A client component calling `useRouter()` from `next/navigation` throws "invariant expected app router to be mounted" when a server screen that contains it is rendered with `renderToStaticMarkup` in a unit test.
- **Why:** The App Router context exists only inside a running Next app.
- **Where:** `app/_components/recap/RegenerateButton.tsx` (reloads with `window.location.reload()` after a successful action instead)
- **Learned:** Keep router hooks out of components that markup tests render, or re-read the page by reloading after the server's answer.
