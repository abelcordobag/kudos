import type { UserId } from '../../shared/ids'
import { ok } from '../../shared/result'
import { DEFAULT_MONTHLY_ALLOWANCE } from '../domain/allowance'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'

export class InMemoryAllowanceSettingRepository implements AllowanceSettingRepository {
  readonly changes: { value: number; by: UserId; at: Date }[] = []

  constructor(private value: number = DEFAULT_MONTHLY_ALLOWANCE) {}

  async get() {
    return ok(this.value)
  }

  async set(value: number, by: UserId, at: Date) {
    this.value = value
    this.changes.push({ value, by, at })
    return ok(undefined)
  }
}
