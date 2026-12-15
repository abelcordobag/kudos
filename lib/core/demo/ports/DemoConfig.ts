/** Public-demo settings, read from the environment by an adapter. */
export interface DemoConfig {
  /** Hours between automatic resets of the demo data; null disables the reset. */
  readonly resetIntervalHours: number | null
}
