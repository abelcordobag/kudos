import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

// ---------------------------------------------------------------------------
// Architecture boundary (see CLAUDE.md, "Architecture").
// lib/core is pure TypeScript. Anything external is a port owned by the core
// and implemented by an adapter in lib/infra.
// ---------------------------------------------------------------------------
const CORE_BOUNDARY =
  'Architecture boundary: lib/core is pure. Define a port in lib/core/<context>/ports and implement it in lib/infra/<context>.'

const NODE_BUILTINS = [
  'fs', 'fs/promises', 'crypto', 'path', 'os', 'process', 'child_process',
  'http', 'https', 'net', 'worker_threads',
]

const coreBoundary = {
  name: 'kudos/core-boundary',
  files: ['lib/core/**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        // Exact package names.
        paths: [
          // framework
          'next', 'react', 'react-dom', 'server-only', 'client-only',
          // persistence
          'drizzle-orm', 'drizzle-kit', 'better-sqlite3', 'sqlite3', 'sqlite', 'bun:sqlite', 'pg', 'postgres',
          // AI SDKs
          'ai', 'openai', 'ollama',
          // Node built-ins (the node: scheme is covered by a pattern below)
          ...NODE_BUILTINS,
        ].map((name) => ({ name, message: CORE_BOUNDARY })),
        patterns: [
          {
            group: [
              // framework
              'next/**', 'react/**', 'react-dom/**',
              // persistence
              'drizzle-orm/**', 'drizzle-kit/**', '@libsql/**', 'pg/**',
              // AI SDKs
              'ai/**', '@ai-sdk/**', '@anthropic-ai/**', 'openai/**', '@google/genai', '@google/generative-ai', '@mistralai/**',
              // Node built-ins
              'node:*', 'node:*/**',
              // our own infrastructure, by alias or by relative path
              '@/lib/infra', '@/lib/infra/**', '**/infra/**',
            ],
            message: CORE_BOUNDARY,
          },
        ],
      },
    ],
    'no-restricted-globals': [
      'error',
      { name: 'process', message: `${CORE_BOUNDARY} (No environment variables: inject configuration through a port.)` },
      { name: 'fetch', message: `${CORE_BOUNDARY} (No I/O in the core.)` },
      { name: 'crypto', message: `${CORE_BOUNDARY} (Ids and randomness come from a port.)` },
      { name: 'require', message: CORE_BOUNDARY },
    ],
    'no-restricted-syntax': [
      'error',
      {
        selector: "MemberExpression[object.name='globalThis'][property.name=/^(process|fetch|crypto)$/]",
        message: CORE_BOUNDARY,
      },
      { selector: 'ImportExpression', message: `${CORE_BOUNDARY} (No dynamic imports in the core.)` },
      {
        selector: "NewExpression[callee.name='Date'][arguments.length=0]",
        message: `${CORE_BOUNDARY} (Use the Clock port instead of new Date().)`,
      },
      {
        selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
        message: `${CORE_BOUNDARY} (Use the Clock port instead of Date.now().)`,
      },
      {
        selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
        message: `${CORE_BOUNDARY} (Inject randomness through a port.)`,
      },
    ],
  },
}

// Entry adapters and the db:* scripts reach infrastructure only through the
// composition root, so makeContainer() stays the single place that
// instantiates adapters and opens the database.
const compositionRootOnly = {
  name: 'kudos/composition-root-only',
  files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', 'scripts/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: '(^@/lib|/)/?infra/(?!composition/container$)',
            message:
              'Entry adapters only import makeContainer() from @/lib/infra/composition/container. Adapters are instantiated in the composition root.',
          },
          {
            group: ['drizzle-orm', 'drizzle-orm/**', 'better-sqlite3'],
            message: 'No database access in entry adapters: call a use-case from makeContainer().',
          },
        ],
      },
    ],
  },
}

// The database maintenance operations (migrate, seed, recreate) belong to the
// npm db:* scripts, never to a page, action or route.
const NO_MAINTENANCE = [
  {
    selector: "MemberExpression[property.name='maintenance']",
    message: 'container.maintenance is for the npm db:* scripts only. Entry adapters execute use-cases.',
  },
]

// Colors come only from the design tokens in app/globals.css (bg-surface,
// text-muted, var(--k-accent)…). A hex, rgb()/hsl() value or a Tailwind palette
// class in app/ fails, in class names, SVG attributes and inline styles alike,
// so an inline style is no way around it. `currentColor`, `transparent` and
// `var(--…)` are fine.
const TOKENS_ONLY = 'Use a design token from app/globals.css (e.g. bg-surface, text-accent-text, var(--k-accent)), not a raw color.'
const HEX = '/(^|[^\\w&])#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\\w-])/i'
const COLOR_FUNCTION = '/\\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(/i'
const PALETTE_CLASS =
  '/(^|[\\s:])(bg|text|border(-[trblxy])?|ring|outline|fill|stroke|from|via|to|shadow|decoration|accent|caret|divide|placeholder)-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3})\\b/'
const COLOR_STYLE_KEY = '/^(color|background|backgroundColor|border|borderColor|borderTopColor|borderRightColor|borderBottomColor|borderLeftColor|outline|outlineColor|fill|stroke|boxShadow|textDecorationColor|caretColor)$/'
const TOKENS_ONLY_SELECTORS = [
  { selector: `Literal[value=${HEX}]`, message: TOKENS_ONLY },
  { selector: `TemplateElement[value.raw=${HEX}]`, message: TOKENS_ONLY },
  { selector: `Literal[value=${COLOR_FUNCTION}]`, message: TOKENS_ONLY },
  { selector: `TemplateElement[value.raw=${COLOR_FUNCTION}]`, message: TOKENS_ONLY },
  { selector: `Literal[value=${PALETTE_CLASS}]`, message: TOKENS_ONLY },
  { selector: `TemplateElement[value.raw=${PALETTE_CLASS}]`, message: TOKENS_ONLY },
  {
    // A named color in an inline style (color: 'red'): only var(--…), currentColor, transparent or inherit.
    selector: `JSXAttribute[name.name='style'] Property[key.name=${COLOR_STYLE_KEY}] > Literal:not([value=/^(var\\(|currentColor$|transparent$|inherit$|none$)/])`,
    message: TOKENS_ONLY,
  },
]

// One block for app/: ESLint keeps only the last config of a rule per file,
// so these selectors live together.
const appRestrictedSyntax = {
  name: 'kudos/app-entry-syntax',
  files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-syntax': ['error', ...NO_MAINTENANCE, ...TOKENS_ONLY_SELECTORS],
  },
}

// Soft deletes only: nothing in the repository deletes rows, except the one
// approved exception below (the public demo's transactional reset).
const SOFT_DELETE_ONLY =
  'No hard deletes: set deleted_at (soft delete) and filter it on reads. To start over, npm run db:reset restores the demo data.'
const noHardDeletes = {
  name: 'kudos/no-hard-deletes',
  files: ['lib/infra/**/*.ts', 'scripts/**/*.ts'],
  // The one approved exception: the public demo's transactional reset (see the file's header).
  ignores: ['lib/infra/demo/DrizzleDemoDataStore.ts'],
  rules: {
    'no-restricted-syntax': [
      'error',
      { selector: "CallExpression[callee.property.name='delete']", message: SOFT_DELETE_ONLY },
      { selector: 'Literal[value=/\\bdelete\\s+from\\b/i]', message: SOFT_DELETE_ONLY },
      { selector: 'TemplateElement[value.raw=/\\bdelete\\s+from\\b/i]', message: SOFT_DELETE_ONLY },
    ],
  },
}

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  coreBoundary,
  compositionRootOnly,
  appRestrictedSyntax,
  noHardDeletes,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'coverage/**', 'reports/**', '.stryker-tmp/**', 'next-env.d.ts', '.claude/**', '.chiron/**']),
])
