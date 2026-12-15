import { sql } from 'drizzle-orm'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { HealthProbe } from '@/lib/core/shared/health'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from './db/connection'

/** Runs `select 1`. Opening the database lazily inside the try covers a missing DATABASE_PATH too. */
export class SqliteHealthProbe implements HealthProbe {
  constructor(private readonly db: () => KudosDatabase) {}

  async check(): Promise<Result<void, InfrastructureError>> {
    try {
      this.db().get(sql`select 1`)
      return ok(undefined)
    } catch (cause) {
      return err(new InfrastructureError('Database unreachable', cause))
    }
  }
}
