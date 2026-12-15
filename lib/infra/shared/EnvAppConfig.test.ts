import { describe, expect, it } from 'vitest'
import { DEFAULT_TIME_ZONE, EnvAppConfig } from './EnvAppConfig'

describe('EnvAppConfig', () => {
  it('defaults the time zone to America/New_York', () => {
    expect(DEFAULT_TIME_ZONE).toBe('America/New_York')
    expect(new EnvAppConfig({}).timeZone).toBe('America/New_York')
    expect(new EnvAppConfig({ APP_TIMEZONE: '  ' }).timeZone).toBe('America/New_York')
  })

  it('reads APP_TIMEZONE', () => {
    expect(new EnvAppConfig({ APP_TIMEZONE: 'Europe/Madrid' }).timeZone).toBe('Europe/Madrid')
  })

  it('fails fast on an unknown time zone', () => {
    expect(() => new EnvAppConfig({ APP_TIMEZONE: 'Mars/Olympus' })).toThrow('APP_TIMEZONE')
  })
})
