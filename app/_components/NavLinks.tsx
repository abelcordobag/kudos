'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/', label: 'Wall' },
  { href: '/rewards', label: 'Rewards' },
  { href: '/profile', label: 'My profile' },
  { href: '/recap', label: 'Monthly recap' },
] as const

/** `showAdmin` comes from the UserPolicy via GetCurrentUser; the admin page checks again. */
export function NavLinks({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname()
  const links = showAdmin ? [...LINKS, { href: '/admin', label: 'Admin' }] : LINKS

  return (
    <nav aria-label="Main" className="min-w-0">
      {/* Wraps on narrow screens so every link stays visible (no hidden sideways scroll). */}
      <ul className="flex flex-wrap gap-1 whitespace-nowrap">
        {links.map(({ href, label }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`block rounded-full px-3.5 py-2 text-[15px] focus-visible:outline-2 focus-visible:outline-accent ${
                  active ? 'bg-accent font-semibold text-on-accent' : 'text-ink-soft hover:bg-surface hover:text-ink'
                }`}
              >
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
