import type { Clock } from '../clock'

/** Hand-written fake of the Clock port for unit tests. */
export class FixedClock implements Clock {
  constructor(private at: Date) {}

  now(): Date {
    return new Date(this.at.getTime())
  }

  set(at: Date): void {
    this.at = at
  }
}
