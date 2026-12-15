/** Cookie attributes the app uses. */
export interface CookieOptions {
  readonly httpOnly: boolean
  readonly sameSite: 'lax' | 'strict'
  readonly secure: boolean
  readonly path: string
  /** Seconds; 0 expires the cookie at once. */
  readonly maxAge: number
}

/**
 * The request's cookies, as seen by infra adapters. NextCookieJar backs it in
 * the app; tests use InMemoryCookieJar. Not a core port: only adapters use it.
 */
export interface CookieJar {
  get(name: string): Promise<string | undefined>
  set(name: string, value: string, options: CookieOptions): Promise<void>
}
