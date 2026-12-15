/** Application settings the core needs. Read from the environment by an adapter. */
export interface AppConfig {
  /** IANA time zone of the company, e.g. "America/New_York". Months and days are computed in it. */
  readonly timeZone: string
}
