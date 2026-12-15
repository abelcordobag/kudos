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
