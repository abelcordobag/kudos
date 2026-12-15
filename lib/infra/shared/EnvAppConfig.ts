import type { AppConfig } from '@/lib/core/shared/config'

export const DEFAULT_TIME_ZONE = 'America/New_York'

/** Reads AppConfig from environment variables. Fails fast on an unknown time zone. */
export class EnvAppConfig implements AppConfig {
  readonly timeZone: string

  constructor(env: Readonly<Record<string, string | undefined>> = process.env) {
    const timeZone = env.APP_TIMEZONE?.trim() || DEFAULT_TIME_ZONE
    try {
      new Intl.DateTimeFormat('en-US', { timeZone })
    } catch {
      throw new Error(`APP_TIMEZONE is not a valid IANA time zone: "${timeZone}"`)
    }
    this.timeZone = timeZone
  }
}
