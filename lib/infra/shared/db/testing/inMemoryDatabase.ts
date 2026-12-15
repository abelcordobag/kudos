import { applyMigrations, IN_MEMORY, openSqlite, type SqliteConnection } from '../connection'

/** A fresh in-memory SQLite database with the real migrations applied. For tests only. */
export const inMemoryDatabase = (): SqliteConnection => {
  const connection = openSqlite(IN_MEMORY)
  applyMigrations(connection.db)
  return connection
}
