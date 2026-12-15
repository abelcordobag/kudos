# config

Setup and configuration — env vars, flags, how to run the project.

## Toolchain versions are pinned by what eslint-config-next supports

- **What:** npm is the package manager. ESLint is 9.x, not 10, because `eslint-config-next` 16 declares ESLint 9 as its peer. The Vitest config is `vitest.config.mts`.
- **Why:** npm resolved ESLint 9 from the peer range. A `.ts` Vitest config is loaded as CommonJS (the package has no `"type": "module"`) and Vite warns that ESM syntax there will stop working.
- **Where:** `package.json`, `eslint.config.mjs`, `vitest.config.mts`
- **Learned:** Lint runs as `eslint .` (Next 16 has no `next lint`). Dark mode is a Tailwind 4 `@custom-variant` in `app/globals.css`: it follows `prefers-color-scheme` and `data-theme="light|dark"` on `<html>` overrides it.
