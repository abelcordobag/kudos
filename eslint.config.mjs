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
const noMaintenanceInApp = {
  name: 'kudos/no-maintenance-in-app',
  files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: "MemberExpression[property.name='maintenance']",
        message: 'container.maintenance is for the npm db:* scripts only. Entry adapters execute use-cases.',
      },
    ],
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
  noMaintenanceInApp,
  noHardDeletes,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'coverage/**', 'next-env.d.ts', '.claude/**', '.chiron/**']),
])
