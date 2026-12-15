# architecture

How the system is put together — layers, boundaries, and how data flows.

## The lib/core boundary is enforced by ESLint, not by review

- **What:** `eslint.config.mjs` has two blocks. `kudos/core-boundary` fails lint when `lib/core/**` imports next, React, Drizzle, a SQLite driver, an AI SDK, a Node built-in or `lib/infra/**`, or uses `process`, `fetch`, global `crypto`, `Date.now()`, `new Date()` or `Math.random()`. `kudos/composition-root-only` lets `app/**` import from `lib/infra` only `@/lib/infra/composition/container`, and blocks Drizzle and the driver there.
- **Why:** The product brief makes the hexagonal contract non-negotiable; a rule that lives only in a document gets broken.
- **Where:** `eslint.config.mjs`, `CLAUDE.md` (section "Architecture")
- **Learned:** Every boundary message starts with "Architecture boundary:". When a new provider package is added (another AI SDK, a Postgres driver), add it to the lists in `kudos/core-boundary`. The rule also applies to test files under `lib/core`; `new Date('2026-01-01')` with an argument is allowed, `new Date()` is not.

## One Drizzle schema in lib/infra/shared/db, vocabulary in the core

- **What:** All tables live in `lib/infra/shared/db/schema.ts`. The values their CHECK constraints allow (categories, points 5–50, message length, reward types, statuses, reactions, roles) are imported from `lib/core/<context>/domain` and `lib/core/shared/identity.ts`, so the database and the domain share one source. Migrations are generated into `lib/infra/shared/db/migrations/`; CI regenerates them and fails on a difference.
- **Why:** Foreign keys cross contexts (a kudo points to users), so splitting the schema per context gains nothing. Keeping it in infra means a Postgres move is a new schema plus adapters.
- **Where:** `lib/infra/shared/db/`, `drizzle.config.ts`, `.github/workflows/ci.yml` (step "Migrations match the schema")
- **Learned:** The schema uses relative imports, not `@/`, because drizzle-kit loads it with its own loader. Stored values are slugs (`saved_the_day`, `day_off`, `clap`); the labels and emojis live in the domain files.
