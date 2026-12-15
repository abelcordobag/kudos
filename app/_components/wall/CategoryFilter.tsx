import Link from 'next/link'
import { KUDO_CATEGORIES, KUDO_CATEGORY_LABELS, type KudoCategory } from '@/lib/core/kudos/domain/kudo'

export const chip = (active: boolean) =>
  `block whitespace-nowrap rounded-full px-3.5 py-[7px] text-sm focus-visible:outline-2 focus-visible:outline-accent ${
    active ? 'bg-accent font-semibold text-on-accent' : 'border border-line text-ink-soft hover:border-accent-line hover:text-ink'
  }`

/** Category filter kept in the URL (?category=), so it survives a reload and can be shared. */
export function CategoryFilter({ current }: { current: KudoCategory | undefined }) {
  return (
    <nav aria-label="Filter by category">
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link href="/" scroll={false} aria-current={current === undefined ? 'page' : undefined} className={chip(current === undefined)}>
            All
          </Link>
        </li>
        {KUDO_CATEGORIES.map((category) => (
          <li key={category}>
            <Link
              href={`/?category=${category}`}
              scroll={false}
              aria-current={current === category ? 'page' : undefined}
              className={chip(current === category)}
            >
              {KUDO_CATEGORY_LABELS[category]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
