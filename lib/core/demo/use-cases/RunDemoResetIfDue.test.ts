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
    expect(due).toEqual({ ok: true, value: { kind: 'reset', reason: 'due', counts: { users: 12, kudos: 54, rewards: 8 } } })
    expect(notAgain.ok && notAgain.value.kind).toBe('notDue')
    expect(second.ok && second.value.kind).toBe('reset')
    expect(store.restores).toEqual([hoursLater(6), hoursLater(12)])
  })

  it('counts from the stored last reset, so a restart does not move it', async () => {
    const { store, clock, tick } = setup(6)
    store.last = hoursLater(-5)
    store.storedVersion = store.seedVersion

    clock.set(start) // the process restarted 5 h after the last reset
    const afterRestart = await tick()
    clock.set(hoursLater(1))
    const due = await tick()

    expect(afterRestart.ok && afterRestart.value.kind).toBe('notDue')
    expect(due.ok && due.value.kind).toBe('reset')
  })

  it('does not reset before the interval when the stored data has the same seed version', async () => {
    const { store, clock, tick } = setup(6)
    store.last = hoursLater(-1)
    store.storedVersion = store.seedVersion

    clock.set(start) // a restart 1 h after the last reset, same code
    const afterRestart = await tick()

    expect(afterRestart).toEqual({ ok: true, value: { kind: 'notDue', nextAt: hoursLater(5) } })
    expect(store.restores).toEqual([])
  })

  it('resets once, at the first tick, when the stored data comes from another seed version', async () => {
    const { store, audit, clock, tick } = setup(6)
    store.last = hoursLater(-1) // reset an hour ago by the previous deploy
    store.storedVersion = store.seedVersion - 1

    clock.set(start)
    const first = await tick()
    clock.set(hoursLater(1))
    const second = await tick()

    expect(first).toEqual({ ok: true, value: { kind: 'reset', reason: 'seedChanged', counts: { users: 12, kudos: 54, rewards: 8 } } })
    expect(second).toEqual({ ok: true, value: { kind: 'notDue', nextAt: hoursLater(6) } })
    expect(store.restores).toEqual([start])
    expect(audit.entries).toEqual([{ actorId: null, action: 'demo.reset', targetId: null, outcome: 'ok', at: start }])
  })

  it('treats data stored before seed versions existed as another version', async () => {
    const { store, tick } = setup(6)
    store.last = hoursLater(-1)
    store.storedVersion = null

    const result = await tick()

    expect(result.ok && result.value.kind === 'reset' && result.value.reason).toBe('seedChanged')
  })

  it('records the current seed version with the baseline, so a fresh deploy is not reset again', async () => {
    const { store, clock, tick } = setup(6)
    await tick()
    clock.set(hoursLater(1))

    expect(await tick()).toEqual({ ok: true, value: { kind: 'notDue', nextAt: hoursLater(6) } })
    expect(store.restores).toEqual([])
  })

  it('leaves the data alone when the reset is disabled, even with another seed version', async () => {
    const { store, tick } = setup(null)
    store.last = hoursLater(-1)
    store.storedVersion = store.seedVersion - 1

    expect(await tick()).toEqual({ ok: true, value: { kind: 'disabled' } })
    expect(store.restores).toEqual([])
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
