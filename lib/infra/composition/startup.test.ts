import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok } from '@/lib/core/shared/result'
import { startDemoResetTick } from './startup'

describe('startDemoResetTick', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('runs right away and then on every interval', async () => {
    const holder = {}
    let calls = 0
    const tick = async () => (calls++, ok({ kind: 'disabled' as const }))

    startDemoResetTick(tick, () => undefined, holder, 1000)
    await vi.advanceTimersByTimeAsync(3000)

    expect(calls).toBe(4)
    clearInterval((holder as { __kudosDemoResetTick?: ReturnType<typeof setInterval> }).__kudosDemoResetTick)
  })

  it('starts only once per process, so a dev reload does not duplicate it', async () => {
    const holder = {}
    let calls = 0
    const tick = async () => (calls++, ok({ kind: 'disabled' as const }))

    const first = startDemoResetTick(tick, () => undefined, holder, 1000)
    const second = startDemoResetTick(tick, () => undefined, holder, 1000)
    await vi.advanceTimersByTimeAsync(1000)

    expect([first, second]).toEqual([true, false])
    expect(calls).toBe(2)
    clearInterval((holder as { __kudosDemoResetTick?: ReturnType<typeof setInterval> }).__kudosDemoResetTick)
  })

  it('logs a reset without any data beyond counts', async () => {
    const holder = {}
    const logs: string[] = []

    startDemoResetTick(async () => ok({ kind: 'reset' as const, reason: 'due' as const, counts: { users: 12, kudos: 30, rewards: 8 } }), (m) => logs.push(m), holder, 1000)
    await vi.advanceTimersByTimeAsync(0)

    expect(logs).toEqual(['demo reset: data restored (30 kudos)'])
    clearInterval((holder as { __kudosDemoResetTick?: ReturnType<typeof setInterval> }).__kudosDemoResetTick)
  })

  it('says when a reset at boot came from a changed seed', async () => {
    const holder = {}
    const logs: string[] = []

    startDemoResetTick(async () => ok({ kind: 'reset' as const, reason: 'seedChanged' as const, counts: { users: 12, kudos: 54, rewards: 8 } }), (m) => logs.push(m), holder, 1000)
    await vi.advanceTimersByTimeAsync(0)

    expect(logs).toEqual(['demo reset: data restored (54 kudos), the seed changed'])
    clearInterval((holder as { __kudosDemoResetTick?: ReturnType<typeof setInterval> }).__kudosDemoResetTick)
  })
})
