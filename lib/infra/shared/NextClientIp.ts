import { headers } from 'next/headers'

/**
 * The client IP of the current request, as seen behind Railway's proxy: the
 * LAST value of x-forwarded-for, which the proxy appends (earlier values come
 * from the client and can be forged). Null outside a request (startup, the
 * demo-reset tick) or when the header is missing.
 *
 * The value is used only to compute a hash in DrizzleAuditLog. Never log it.
 */
export const clientIpFromForwardedFor = (header: string | null): string | null => {
  const last = header?.split(',').at(-1)?.trim()
  return last ? last : null
}

export const nextClientIp = async (): Promise<string | null> => {
  try {
    return clientIpFromForwardedFor((await headers()).get('x-forwarded-for'))
  } catch {
    return null
  }
}
