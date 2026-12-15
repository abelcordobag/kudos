import { describe, expect, it } from 'vitest'
import { SystemClock } from '../shared/SystemClock'
import { makeContainer } from './container'

describe('makeContainer', () => {
  it('wires the SystemClock adapter to the Clock port', () => {
    const container = makeContainer()

    expect(container.clock).toBeInstanceOf(SystemClock)
    expect(container.clock.now()).toBeInstanceOf(Date)
  })
})
