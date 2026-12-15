import type { DemoConfig } from '@/lib/core/demo/ports/DemoConfig'
import type { AppConfig } from '@/lib/core/shared/config'

export const DEFAULT_TIME_ZONE = 'America/New_York'

/** Reads AppConfig and DemoConfig from environment variables. Fails fast on invalid values. */
export class EnvAppConfig implements AppConfig, DemoConfig {
  readonly timeZone: string
  readonly resetIntervalHours: number | null

  constructor(env: Readonly<Record<string, string | undefined>> = process.env) {
    const timeZone = env.APP_TIMEZONE?.trim() || DEFAULT_TIME_ZONE
    try {
      new Intl.DateTimeFormat('en-US', { timeZone })
    } catch {
      throw new Error(`APP_TIMEZONE is not a valid IANA time zone: "${timeZone}"`)
    }
    this.timeZone = timeZone

    const interval = env.DEMO_RESET_INTERVAL_HOURS?.trim()
    if (!interval) {
      this.resetIntervalHours = null
    } else {
      const hours = Number(interval)
      if (!Number.isFinite(hours) || hours <= 0) {
        throw new Error(`DEMO_RESET_INTERVAL_HOURS must be a positive number of hours, or empty to disable: "${interval}"`)
      }
      this.resetIntervalHours = hours
    }
  }
}
