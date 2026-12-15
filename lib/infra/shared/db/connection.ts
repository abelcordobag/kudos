import { mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { schema } from './schema'

export type KudosDatabase = BetterSQLite3Database<typeof schema>

export interface SqliteConnection {
  readonly db: KudosDatabase
  /** The raw driver handle, for pragmas and tests that need SQL below Drizzle. */
  readonly sqlite: Database.Database
  close(): void
}

export const MIGRATIONS_FOLDER = resolve(process.cwd(), 'lib/infra/shared/db/migrations')

export const IN_MEMORY = ':memory:'

/** DATABASE_PATH is required: there is no implicit database file. */
export const readDatabasePath = (env: Readonly<Record<string, string | undefined>> = process.env): string => {
  const path = env.DATABASE_PATH?.trim()
  if (!path) throw new Error('DATABASE_PATH is not set. Copy .env.example to .env and set it (e.g. ./data/kudos.db).')
  return path
}

/**
 * Opens a SQLite database. Only the composition root (and tests, with
 * ":memory:") call this.
 */
export const openSqlite = (path: string): SqliteConnection => {
  if (path !== IN_MEMORY) mkdirSync(dirname(resolve(path)), { recursive: true })
  const sqlite = new Database(path)
  sqlite.pragma('foreign_keys = ON')
  if (path !== IN_MEMORY) sqlite.pragma('journal_mode = WAL')
  return { db: drizzle(sqlite, { schema }), sqlite, close: () => sqlite.close() }
}

/** Applies the generated migrations in MIGRATIONS_FOLDER. */
export const applyMigrations = (db: KudosDatabase): void => {
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}

/**
 * Removes the database file and its WAL/SHM/journal companions. Used only by
 * `npm run db:reset`; the connection must be closed first.
 */
export const removeSqliteFiles = (path: string): void => {
  if (path === IN_MEMORY) return
  for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(`${path}${suffix}`, { force: true })
}
