import { defineConfig } from 'drizzle-kit'

// Migrations are generated from the schema (npm run db:generate) and applied by
// npm run db:migrate. Never write SQL by hand.
export default defineConfig({
  dialect: 'sqlite',
  schema: './lib/infra/shared/db/schema.ts',
  out: './lib/infra/shared/db/migrations',
  strict: true,
  verbose: true,
})
