import Link from 'next/link'
import { KUDO_CATEGORIES, KUDO_CATEGORY_LABELS, type KudoCategory } from '@/lib/core/kudos/domain/kudo'

const chip = (active: boolean) =>
  `block whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${
    active
      ? 'border-indigo-600 bg-indigo-600 text-white'
      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
  }`

/** Category filter kept in the URL (?category=), so it survives a reload and can be shared. */
export function CategoryFilter({ current }: { current: KudoCategory | undefined }) {
  return (
    <nav aria-label="Filter by category" className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      <ul className="flex gap-2">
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
