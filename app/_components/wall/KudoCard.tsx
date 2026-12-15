import type { ReactNode } from 'react'
import type { KudoFeedItemDto } from '@/app/_server/kudos'
import { isKudoCategory, KUDO_CATEGORY_LABELS } from '@/lib/core/kudos/domain/kudo'
import { Avatar } from '../Avatar'
import { formatKudoDate } from './format'

/**
 * One kudo on the Wall. The message is untrusted text written by a person:
 * it is rendered as a React text node (escaped), never as HTML.
 */
export function KudoCard({ kudo, timeZone, children }: { kudo: KudoFeedItemDto; timeZone: string; children?: ReactNode }) {
  const category = isKudoCategory(kudo.category) ? KUDO_CATEGORY_LABELS[kudo.category] : kudo.category

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <header className="flex items-start gap-3">
        <Avatar name={kudo.sender.name} url={kudo.sender.avatarUrl} />
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug">
            <span className="font-semibold">{kudo.sender.name}</span>
            <span className="text-slate-500 dark:text-slate-400"> gave kudos to </span>
            <span className="font-semibold">{kudo.receiver.name}</span>
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {category}
            </span>
            <time dateTime={kudo.createdAt}>{formatKudoDate(kudo.createdAt, timeZone)}</time>
          </div>
        </div>
        <span
          className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
          aria-label={`${kudo.points} points`}
        >
          +{kudo.points}
        </span>
      </header>
      <p className="mt-3 whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">{kudo.message}</p>
      {children}
    </article>
  )
}
