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
