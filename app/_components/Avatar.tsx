import Image from 'next/image'
import { avatarTone, initials } from './avatarStyle'

/**
 * A person's picture, or their initials on a color picked from their id.
 * Decorative: the name is always written next to it.
 */
export function Avatar({ id, name, url, size = 36 }: { id: string; name: string; url?: string | null; size?: number }) {
  const radius = size >= 48 ? 'rounded-[14px]' : 'rounded-[10px]'
  if (url) {
    return <Image src={url} alt="" width={size} height={size} unoptimized className={`shrink-0 object-cover ${radius}`} />
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={`inline-grid shrink-0 place-items-center font-semibold text-on-avatar ${radius} ${avatarTone(id)}`}
    >
      {initials(name)}
    </span>
  )
}
