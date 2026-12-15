# kudos

Peer recognition for teams: give kudos with points from a monthly allowance and redeem the points you receive for rewards.

## Setup

Requires Node.js 22 (pinned in `engines` and `.nvmrc`; CI and the deploy run on 22) and npm.

```bash
npm install
cp .env.example .env   # then fill in the values (SESSION_SECRET is required to sign in); .env is git-ignored
npm run db:reset       # create the SQLite database with the demo data
npm run dev            # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | ESLint, including the architecture boundary of `lib/core` |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Vitest unit tests |
| `npm run build` | Production build |
| `npm run db:generate` | Generate a migration after changing the schema |
| `npm run db:migrate` | Apply pending migrations to `DATABASE_PATH` |
| `npm run db:seed` | Insert the demo data into an empty database |
| `npm run db:reset` | Apply the migrations, then restore the demo data in one transaction (works while the app runs; keeps the audit trail) |

## Environment variables

Listed in [.env.example](.env.example). Never commit real values.

| Variable | Purpose |
| --- | --- |
| `DATABASE_PATH` | SQLite file, e.g. `./data/kudos.db`. Required by the `db:*` scripts and by any page that reads data. |
| `SESSION_SECRET` | Signs the demo session cookie. At least 32 random characters; without it nobody can sign in. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. |
| `APP_TIMEZONE` | IANA time zone of the company (default `America/New_York`). Months, the allowance and the daily limit are computed in it. |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` | Writer of the monthly recap summary: `anthropic` with a key (model `claude-haiku-5-5` unless `LLM_MODEL` says otherwise), or `fake` for a local template writer that calls no model. Empty: no writer; the recap shows cached summaries and live numbers. |
| `AUDIT_IP_SALT` | Salt for the audit trail's IP hash. At least 32 random characters. Without it, audit rows have no IP hash. |
| `DEMO_RESET_INTERVAL_HOURS` | Public demo only: hours between automatic resets of the demo data. Empty disables the reset. |

## Database and demo data

The schema is in `lib/infra/shared/db/schema.ts`. Migrations are generated from it with `npm run db:generate` into `lib/infra/shared/db/migrations/` and committed; SQL is never written by hand. CI fails when the schema changes without a migration.

`npm run db:seed` inserts 12 people (one admin), 30 kudos spread over the current month in `APP_TIMEZONE`, 8 example rewards and the default allowance of 100 points. It only inserts: if the database already has data it stops and asks for `npm run db:reset`. Nothing in the application deletes rows, with one approved exception: restoring the demo data (`db:reset` and the public demo's periodic reset) empties the demo tables and reinserts the seed in one transaction. It never touches the audit trail, and `db:reset` refuses to run when `NODE_ENV=production`.

On start the server applies the migrations and seeds an empty database, so a fresh deploy needs no manual step.

Balances are never stored: received, reserved and spent points are computed from kudos and redemptions.

## Demo login

There is no real authentication in the MVP. `/login` is the welcome page: the rules, the latest kudo, the reward catalog (marked as examples), this month's top receivers and, last, Player select with every active person (the HR admin is tagged). Choosing a card and pressing Start signs you in as that person; everything on the page before that is public data read through use-cases. Every other page sends you to `/login` without a session. The Admin link is shown only to admins, and `/admin` answers "Not authorized" to anyone else. Log out from the header.

Screens: the Wall (`/`), the reward shop (`/rewards`), My profile (`/profile`: points left to give this month, XP to spend with what is on hold and spent, your requests with their status and HR's note, and the kudos you received and gave), Admin (`/admin`: approve or reject pending requests with an optional note, manage the catalog, set the monthly allowance) and Monthly recap (`/recap?month=YYYY-MM`).

The session is an httpOnly, `SameSite=Lax` cookie holding only the user id and an expiry 7 days ahead, signed with `SESSION_SECRET`. The role is read from the database on every request, so a deleted user or a changed role takes effect at once. A tampered, expired or unknown cookie counts as signed out. Company SSO can replace it later by swapping one adapter in `makeContainer()`.

## The Wall

`/` shows kudos newest first, 20 at a time with "Load more". The category chips set `?category=` in the URL; an unknown value shows everything. Clap, love and rocket toggle your reaction. The side column shows the points you have left to give, the XP (received points) you can spend and this month's most thanked people. "Give kudos" opens a form that shows what you have left and a live line with what the kudo gives and what you keep. A sent kudo appears at the top with a short confetti burst, which is skipped when the system asks for reduced motion. The server decides every rule; the form only words its answer.

## Server actions

The UI calls server actions in `app/actions/`. Each returns `{ ok: true, data }` or `{ ok: false, error: { tag, message, field? } }`, where `tag` is the domain error (`Validation`, `Unauthorized`, `NotFound`, `Conflict`, `SelfKudo`, `DailyLimitReached`, `AllowanceExceeded`, `InsufficientBalance`, `Infrastructure`).

| Action | What it does |
| --- | --- |
| `giveKudo({ receiverId, points, message, category })` | Gives a kudo from the signed-in person |
| `listKudos({ mine?, category?, limit?, cursor? })` | Kudos newest first, 20 per page by default (max 50). `mine: 'received' \| 'given'` keeps only the caller's own kudos on that side |
| `toggleReaction({ kudoId, reaction })` | Adds or removes `clap`, `heart` (love) or `rocket` |
| `listTopReceivers({ limit })` | Most points received this month (1–10 people); public |
| `getRemainingAllowance()` | Allowance, given and remaining this month, and when it resets |
| `getMonthlyAllowance()` / `setMonthlyAllowance({ monthlyAllowance })` | Read the setting; change it (admin only, 0–1000) |
| `logIn(form)` / `logOut()` | Demo login with the chosen `userId`; log out (form POST only) |
| `getMyPoints()` | Your received, reserved, spent and available points |
| `listRewardCatalog()` | Active rewards, cheapest first; public |
| `requestRedemption({ rewardId })` | Reserves the reward's cost (and one unit of a stocked reward); `InsufficientBalance`, `Conflict` (inactive or out of stock) or `NotFound` otherwise |
| `listMyRedemptions()` | Your requests, newest first |
| `listPendingRedemptions()` | Everyone's pending requests, oldest first, each with what its requester can still redeem (admin only) |
| `approveRedemption({ redemptionId, note? })` / `rejectRedemption({ redemptionId, note? })` | Decide a pending request (admin only); a decided request is a `Conflict` |
| `listAllRewards()` | Every reward that is not deleted, active or not (admin only) |
| `createReward({ name, description?, cost, type, stock?, active? })` / `updateReward({ rewardId, … })` | Admin only; other fields are ignored. New rewards get the label "Example – values set by the company" |
| `deactivateReward({ rewardId })` / `deleteReward({ rewardId })` | Admin only; delete is a soft delete and existing requests still load |
| `regenerateRecap({ month })` | Admin only, with a writer configured; replaces the month's summary. `Cooldown` within 10 minutes of the month's last writer call, `Conflict` without a writer |

Without a valid session every action except `listTopReceivers` and `listRewardCatalog` answers `Unauthorized`.

## Monthly recap

`/recap` shows a month (the current one by default; the arrows move between months): stat tiles, who helped the most different people, the top categories, and two single-series bar charts (kudos per week, points per category), each with a hover tooltip per bar and "Show as table". All numbers are computed in the core from the active kudos on every view, never by the model.

The summary is written by an LLM once and cached per month. Opening a month with kudos and no cached summary writes it (when a writer is configured); later views read the cache. "Regenerate" (admins only, shown only when a writer is configured) replaces it. Spend guard: `claude-haiku-5-5`, at most 800 output tokens, no retries, and at most one writer call per month every 10 minutes, decided in the core with the `Clock` and claimed atomically before the call, so a failed call counts too. Kudo messages are sent as JSON inside a `<recap_data>` block that the instructions declare to be data; `<` and `>` in messages are escaped so a message cannot close it. Quotes are kept only if they match a stored message word for word.

The cached summary and the cooldown survive the demo reset. On the public demo, set `LLM_API_KEY` once, open the recap to write the month's summary, then remove the key: the summary stays, the numbers stay live, and Regenerate disappears. With no key and no cache the page says the summary has not been generated yet.

## Points and redemptions

Received points never expire. Available = received − reserved − spent, recomputed from kudos and redemption records (there is no balance column; the formula lives in `lib/core/redemption/domain/points.ts`). A request reserves the reward's cost at that moment; approving moves it to spent, rejecting releases it and gives a stocked reward its unit back. Each of these runs in one SQLite `IMMEDIATE` transaction, so two requests can never spend the same points and available never goes negative.

`npm run test:mutation` runs StrykerJS on the redemption and rewards rules, their policies and their adapters (minutes, not part of CI). The HTML report goes to `reports/mutation/` (git-ignored).

## Architecture

Hexagonal (Ports & Adapters), enforced by lint. The full contract is in [CLAUDE.md](CLAUDE.md).

```
app/                         entry adapters (pages, server actions, route handlers)
lib/core/shared/             kernel: Result, DomainError, branded ids, IdentityProvider, Clock
lib/core/<context>/          domain, ports, use-cases: pure TypeScript
lib/infra/<context>/         adapters, named <Provider><PortName>.ts
lib/infra/composition/       makeContainer(), the only place adapters are instantiated
```

Contexts: `kudos`, `allowance`, `rewards`, `redemption`, `recap`, `user`.

The database is SQLite with Drizzle. The core does not know that: moving to Postgres means writing new adapters in `lib/infra` and changing the connection in the composition root.

## Audit trail

Every write (giving a kudo, reacting, changing the allowance, logging in and out; later redeeming, approving, rejecting and reward changes) adds one row to `audit_log`, accepted or rejected: actor, action, target id, outcome, time and a salted hash of the client IP. It stores ids only (never kudo text) and never the raw IP. It is not shown in the UI and survives the demo reset.

## Deploy (public demo on Railway)

One service, one replica, SQLite on a Railway volume. Railway builds with **Railpack** (its default builder) on Node.js 22, taken from `engines.node` in `package.json`. `better-sqlite3` needs no compilation there: it ships a prebuilt `linux-x64` binary built on Node-API. `railway.json` sets the build and start commands, the health check (`/healthz`) and the restart policy.

1. In Railway, create a project from the GitHub repository and pick the `main` branch.
2. On the service, add a volume mounted at `/data`.
3. Add the variables (Service → Variables). Generate each secret with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` and paste it only into Railway:
   - `DATABASE_PATH` = `/data/kudos.db`
   - `SESSION_SECRET` (secret)
   - `AUDIT_IP_SALT` (secret)
   - `APP_TIMEZONE` (for example `America/New_York`)
   - `DEMO_RESET_INTERVAL_HOURS` = `6`
   - `LLM_PROVIDER` = `anthropic` and `LLM_API_KEY` only while writing the month's recap; remove the key afterwards (the summary stays cached)
4. Keep the replica count at 1 (SQLite is a single file on one volume).
5. Settings → Networking → Generate domain. Railway serves it over HTTPS.
6. Deploy. On start the server migrates, seeds the empty database, and starts the reset tick. `GET /healthz` answers 200 once the database is reachable.

The build never opens the database (the volume is mounted only at runtime). The reset runs inside the server every `DEMO_RESET_INTERVAL_HOURS`, counted from the last reset stored in the database. There is no endpoint or button for it.
