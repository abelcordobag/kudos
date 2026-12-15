# gotcha

A non-obvious pitfall or trap, learned the hard way.

## Text replacements in tracked files must handle CRLF

- **What:** Files checked out by git on this Windows machine have CRLF line endings (`core.autocrlf`), while files written by the agent have LF. A scripted replace that searches for a multi-line string with `\n` silently does nothing on a CRLF file.
- **Why:** It happened while editing `eslint.config.mjs`: two lint blocks were defined but never registered, and only the unused-variable warning revealed it.
- **Where:** any tracked file, e.g. `eslint.config.mjs`, `CLAUDE.md`
- **Learned:** Use the Edit tool, or normalize line endings before replacing, and check that the replacement actually changed the file.
