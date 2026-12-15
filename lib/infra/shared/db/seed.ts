import { count } from 'drizzle-orm'
import { ConflictError, InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from './connection'
import { buildDemoData, type DemoDataInput } from './demoData'
import { appSettings, kudos, reactions, recaps, redemptions, rewards, users } from './schema'

export interface SeedCounts {
  readonly users: number
  readonly kudos: number
  readonly rewards: number
}

export const NOT_EMPTY_MESSAGE = 'The database already has data. Run `npm run db:reset` to recreate it with the demo data.'

const TABLES = [users, kudos, reactions, rewards, redemptions, appSettings, recaps] as const

/**
 * Inserts the demo data into an empty database, in one transaction. It never
 * deletes or overwrites: if any table has rows it inserts nothing and returns
 * a Conflict asking for `npm run db:reset`.
 */
export const seedDemoData = (db: KudosDatabase, input: DemoDataInput): Result<SeedCounts, ConflictError | InfrastructureError> => {
  try {
    return db.transaction((tx) => {
      const hasRows = TABLES.some((table) => (tx.select({ n: count() }).from(table).get()?.n ?? 0) > 0)
      if (hasRows) return err(new ConflictError(NOT_EMPTY_MESSAGE))

      const data = buildDemoData(input)
      tx.insert(users).values(data.users).run()
      tx.insert(rewards).values(data.rewards).run()
      tx.insert(kudos).values(data.kudos).run()
      tx.insert(appSettings).values(data.settings).run()

      return ok({ users: data.users.length, kudos: data.kudos.length, rewards: data.rewards.length })
    })
  } catch (cause) {
    return err(new InfrastructureError('Could not seed the demo data', cause))
  }
}
