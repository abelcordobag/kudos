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

describe('EnvAppConfig demo reset interval', () => {
  it('is disabled (null) when DEMO_RESET_INTERVAL_HOURS is unset or empty', () => {
    expect(new EnvAppConfig({}).resetIntervalHours).toBeNull()
    expect(new EnvAppConfig({ DEMO_RESET_INTERVAL_HOURS: ' ' }).resetIntervalHours).toBeNull()
  })

  it('reads a positive number of hours, fractions included', () => {
    expect(new EnvAppConfig({ DEMO_RESET_INTERVAL_HOURS: '6' }).resetIntervalHours).toBe(6)
    expect(new EnvAppConfig({ DEMO_RESET_INTERVAL_HOURS: '0.5' }).resetIntervalHours).toBe(0.5)
  })

  it.each(['0', '-6', 'six', 'Infinity'])('fails fast on %s', (value) => {
    expect(() => new EnvAppConfig({ DEMO_RESET_INTERVAL_HOURS: value })).toThrow('DEMO_RESET_INTERVAL_HOURS')
  })
})
