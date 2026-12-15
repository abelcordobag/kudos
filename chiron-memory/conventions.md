# convention

A rule the codebase follows — naming, patterns, and where things live.

## Test fakes of ports live in a testing folder next to the port

- **What:** Reusable hand-written fakes go in `lib/core/<context>/testing/` (for the kernel, `lib/core/shared/testing/FixedClock.ts`). One-off fakes are plain objects inside the test file. `vi.mock` of modules is not used.
- **Why:** "Tests mock ports, not modules" is part of the architecture contract; a shared fake keeps time-dependent tests (month boundary, daily limit) consistent.
- **Where:** `lib/core/shared/testing/FixedClock.ts`, `lib/core/shared/use-case.test.ts`
- **Learned:** `lib/core/shared/use-case.test.ts` holds a sample use-case that shows the full shape (identity, policy, validation, clock, `err` instead of throw); imitate it for real use-cases.
