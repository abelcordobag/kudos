import { describe, expect, it } from 'vitest'
import { FixedClock } from '../../shared/testing/FixedClock'
import { InMemoryAuditLog } from '../../shared/testing/InMemoryAuditLog'
import { InMemoryDemoDataStore } from '../testing/InMemoryDemoDataStore'
import { RunDemoResetIfDue } from './RunDemoResetIfDue'

const start = new Date('2026-12-15T00:00:00Z')
const hoursLater = (h: number) => new Date(start.getTime() + h * 60 * 60 * 1000)

const setup = (resetIntervalHours: number | null) => {
  const store = new InMemoryDemoDataStore()
  const audit = new InMemoryAuditLog()
  const clock = new FixedClock(start)
  return { store, audit, clock, tick: () => new RunDemoResetIfDue(store, { resetIntervalHours }, audit, clock).execute() }
}

describe('RunDemoResetIfDue', () => {
  it('never resets when the interval is unset, however much time passes', async () => {
    const { store, audit, clock, tick } = setup(null)

    const outcomes = []
    for (const h of [0, 6, 48, 24 * 365]) {
      clock.set(hoursLater(h))
      outcomes.push(await tick())
    }

    expect(outcomes.every((o) => o.ok && o.value.kind === 'disabled')).toBe(true)
    expect(store.restores).toEqual([])
    expect(store.last).toBeNull()
    expect(audit.entries).toEqual([])
  })

  it('only sets the baseline on the first tick, without touching data', async () => {
    const { store, tick } = setup(6)

    expect(await tick()).toEqual({ ok: true, value: { kind: 'baseline', at: start } })
    expect(store.restores).toEqual([])
  })

  it('resets when the interval has passed since the last reset, and not a moment before', async () => {
    const { store, clock, tick } = setup(6)
    await tick()

    clock.set(new Date(hoursLater(6).getTime() - 1))
    const early = await tick()
    clock.set(hoursLater(6))
    const due = await tick()
    clock.set(hoursLater(11))
    const notAgain = await tick()
    clock.set(hoursLater(12))
    const second = await tick()

    expect(early).toEqual({ ok: true, value: { kind: 'notDue', nextAt: hoursLater(6) } })
    expect(due).toEqual({ ok: true, value: { kind: 'reset', counts: { users: 12, kudos: 30, rewards: 8 } } })
    expect(notAgain.ok && notAgain.value.kind).toBe('notDue')
    expect(second.ok && second.value.kind).toBe('reset')
    expect(store.restores).toEqual([hoursLater(6), hoursLater(12)])
  })

  it('counts from the stored last reset, so a restart does not move it', async () => {
    const { store, clock, tick } = setup(6)
    store.last = hoursLater(-5)

    clock.set(start) // the process restarted 5 h after the last reset
    const afterRestart = await tick()
    clock.set(hoursLater(1))
    const due = await tick()

    expect(afterRestart.ok && afterRestart.value.kind).toBe('notDue')
    expect(due.ok && due.value.kind).toBe('reset')
  })

  it('audits each reset as a system action with no actor', async () => {
    const { audit, clock, tick } = setup(6)
    await tick()
    clock.set(hoursLater(6))
    await tick()

    expect(audit.entries).toEqual([{ actorId: null, action: 'demo.reset', targetId: null, outcome: 'ok', at: hoursLater(6) }])
  })

  it('returns Infrastructure when the store fails', async () => {
    const { store, tick } = setup(6)
    store.failing = true

    const result = await tick()

    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })
})
