import { cookies } from 'next/headers'
import type { CookieJar, CookieOptions } from './CookieJar'

/**
 * Cookies of the current Next.js request. Reading works in any server
 * component, action or route; setting only in server actions and routes.
 */
export class NextCookieJar implements CookieJar {
  async get(name: string) {
    return (await cookies()).get(name)?.value
  }

  async set(name: string, value: string, options: CookieOptions) {
    ;(await cookies()).set(name, value, options)
  }
}
