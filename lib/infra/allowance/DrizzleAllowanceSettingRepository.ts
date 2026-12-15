import { eq } from 'drizzle-orm'
import { DEFAULT_MONTHLY_ALLOWANCE } from '@/lib/core/allowance/domain/allowance'
import type { AllowanceSettingRepository } from '@/lib/core/allowance/ports/AllowanceSettingRepository'
import { InfrastructureError } from '@/lib/core/shared/errors'
import type { UserId } from '@/lib/core/shared/ids'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { KudosDatabase } from '@/lib/infra/shared/db/connection'
import { appSettings } from '@/lib/infra/shared/db/schema'

const SETTINGS_ROW = 1

export class DrizzleAllowanceSettingRepository implements AllowanceSettingRepository {
  constructor(private readonly db: KudosDatabase) {}

  async get(): Promise<Result<number, InfrastructureError>> {
    try {
      const row = this.db.select({ value: appSettings.monthlyAllowance }).from(appSettings).where(eq(appSettings.id, SETTINGS_ROW)).get()
      return ok(row?.value ?? DEFAULT_MONTHLY_ALLOWANCE)
    } catch (cause) {
      return err(new InfrastructureError('Could not read the monthly allowance', cause))
    }
  }

  async set(monthlyAllowance: number, by: UserId, at: Date): Promise<Result<void, InfrastructureError>> {
    try {
      this.db
        .insert(appSettings)
        .values({ id: SETTINGS_ROW, monthlyAllowance, updatedAt: at, updatedBy: by })
        .onConflictDoUpdate({ target: appSettings.id, set: { monthlyAllowance, updatedAt: at, updatedBy: by } })
        .run()
      return ok(undefined)
    } catch (cause) {
      return err(new InfrastructureError('Could not save the monthly allowance', cause))
    }
  }
}
