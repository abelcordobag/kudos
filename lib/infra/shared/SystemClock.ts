import type { Clock } from '@/lib/core/shared/clock'

export class SystemClock implements Clock {
  now(): Date {
    return new Date()
  }
}
