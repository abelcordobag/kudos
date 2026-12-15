import type { Clock } from '@/lib/core/shared/clock'
import { SystemClock } from '@/lib/infra/shared/SystemClock'

/**
 * Composition root: the ONLY place where adapters are instantiated and
 * injected into use-cases. Entry adapters call makeContainer() and execute a
 * use-case from it; they never construct an adapter themselves.
 */
export interface Container {
  readonly clock: Clock
}

export function makeContainer(): Container {
  const clock: Clock = new SystemClock()

  return { clock }
}
