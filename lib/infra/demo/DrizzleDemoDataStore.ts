import { randomUUID } from 'node:crypto'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { DemoDataStore, DemoState, RestoredCounts } from '@/lib/core/demo/ports/DemoDataStore'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { buildDemoData, DEMO_SEED_VERSION } from '@/lib/infra/shared/db/demoData'
import { appSettings, demoState, kudos, reactions, redemptions, rewards, users } from '@/lib/infra/shared/db/schema'

/**
 * Demo tables in an order that respects foreign keys. audit_log, demo_state,
 * recaps and recap_attempts are NOT here: the recap written while an LLM key
 * was set, and its cooldown, outlive the reset.
 */
const DEMO_TABLES_CHILDREN_FIRST = [reactions, redemptions, kudos, appSettings, rewards, users] as const

/**
 * The public demo's data on SQLite.
 *
 * APPROVED HARD-DELETE EXCEPTION (Railway demo work order): restoreSeed empties
 * the demo tables and inserts the seed again, in one IMMEDIATE transaction, so
 * the app keeps running on the same file (no file deletion, which a running
 * app locks). It never touches audit_log, demo_state, recaps or recap_attempts. This file is the only
 * one exempted from the kudos/no-hard-deletes lint rule.
 */
export class DrizzleDemoDataStore implements DemoDataStore {
  constructor(
    private readonly db: () => KudosDatabase,
    private readonly timeZone: string,
    private readonly newId: () => string = randomUUID,
    readonly seedVersion: number = DEMO_SEED_VERSION,
  ) {}

  async state(): Promise<Result<DemoState | null, InfrastructureError>> {
    try {
      const row = this.db().select().from(demoState).get()
      return ok(row ? { lastResetAt: row.lastResetAt, seedVersion: row.seedVersion ?? null } : null)
    } catch (cause) {
      return err(new InfrastructureError('Could not read the demo state', cause))
    }
  }

  async markBaseline(at: Date): Promise<Result<void, InfrastructureError>> {
    try {
      this.db().insert(demoState).values({ id: 1, lastResetAt: at, seedVersion: this.seedVersion }).onConflictDoNothing().run()
      return ok(undefined)
    } catch (cause) {
      return err(new InfrastructureError('Could not write the demo state', cause))
    }
  }

  async restoreSeed(at: Date): Promise<Result<RestoredCounts, InfrastructureError>> {
    try {
      const data = buildDemoData({ now: at, timeZone: this.timeZone, newId: this.newId })
      return this.db().transaction(
        (tx) => {
          for (const table of DEMO_TABLES_CHILDREN_FIRST) tx.delete(table).run()
          tx.insert(users).values(data.users).run()
          tx.insert(rewards).values(data.rewards).run()
          tx.insert(kudos).values(data.kudos).run()
          tx.insert(appSettings).values(data.settings).run()
          tx.insert(demoState)
            .values({ id: 1, lastResetAt: at, seedVersion: this.seedVersion })
            .onConflictDoUpdate({ target: demoState.id, set: { lastResetAt: at, seedVersion: this.seedVersion } })
            .run()
          return ok({ users: data.users.length, kudos: data.kudos.length, rewards: data.rewards.length })
        },
        { behavior: 'immediate' },
      )
    } catch (cause) {
      return err(new InfrastructureError('Could not restore the demo data', cause))
    }
  }
}
