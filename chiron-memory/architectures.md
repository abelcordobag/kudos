# architecture

How the system is put together — layers, boundaries, and how data flows.

## The lib/core boundary is enforced by ESLint, not by review

- **What:** `eslint.config.mjs` has two blocks. `kudos/core-boundary` fails lint when `lib/core/**` imports next, React, Drizzle, a SQLite driver, an AI SDK, a Node built-in or `lib/infra/**`, or uses `process`, `fetch`, global `crypto`, `Date.now()`, `new Date()` or `Math.random()`. `kudos/composition-root-only` lets `app/**` import from `lib/infra` only `@/lib/infra/composition/container`, and blocks Drizzle and the driver there.
- **Why:** The product brief makes the hexagonal contract non-negotiable; a rule that lives only in a document gets broken.
- **Where:** `eslint.config.mjs`, `CLAUDE.md` (section "Architecture")
- **Learned:** Every boundary message starts with "Architecture boundary:". When a new provider package is added (another AI SDK, a Postgres driver), add it to the lists in `kudos/core-boundary`. The rule also applies to test files under `lib/core`; `new Date('2026-01-01')` with an argument is allowed, `new Date()` is not.
