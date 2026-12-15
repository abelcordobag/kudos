import type { CookieJar, CookieOptions } from '../CookieJar'

/** CookieJar for tests: keeps the last value and options written per name. */
export class InMemoryCookieJar implements CookieJar {
  readonly cookies = new Map<string, { value: string; options?: CookieOptions }>()

  async get(name: string) {
    const cookie = this.cookies.get(name)
    return cookie && cookie.options?.maxAge !== 0 ? cookie.value : undefined
  }

  async set(name: string, value: string, options: CookieOptions) {
    this.cookies.set(name, { value, options })
  }

  /** What a browser (or an attacker) sends back. */
  put(name: string, value: string): this {
    this.cookies.set(name, { value })
    return this
  }
}
