import type { ReactNode } from 'react'
import type { KudoFeedItemDto } from '@/app/_server/kudos'
import { isKudoCategory, KUDO_CATEGORY_LABELS } from '@/lib/core/kudos/domain/kudo'
import { Avatar } from '../Avatar'
import { FlowArrow } from '../icons'
import { formatKudoDate } from './format'

type CardKudo = Pick<KudoFeedItemDto, 'sender' | 'receiver' | 'points' | 'message' | 'category' | 'createdAt'>

export const categoryLabel = (category: string) => (isKudoCategory(category) ? KUDO_CATEGORY_LABELS[category] : category)

/**
 * One kudo: sender → receiver, when, category and +points, then the message.
 * The message is untrusted text written by a person: it is rendered as a React
 * text node (escaped), never as HTML.
 */
export function KudoCard({ kudo, timeZone, children }: { kudo: CardKudo; timeZone: string; children?: ReactNode }) {
  return (
    <article className="rounded-[18px] border border-line bg-surface px-5 py-[18px]">
      <header className="flex flex-wrap items-center gap-2.5">
        <Avatar id={kudo.sender.id} name={kudo.sender.name} url={kudo.sender.avatarUrl} />
        <FlowArrow />
        <Avatar id={kudo.receiver.id} name={kudo.receiver.name} url={kudo.receiver.avatarUrl} />
        <div className="min-w-[150px] flex-1 text-[15px] leading-snug">
          <p>
            <b className="font-semibold">{kudo.sender.name}</b> <span className="text-muted">to</span>{' '}
            <b className="font-semibold">{kudo.receiver.name}</b>
          </p>
          <time dateTime={kudo.createdAt} className="text-[13px] text-muted">
            {formatKudoDate(kudo.createdAt, timeZone)}
          </time>
        </div>
        <span className="rounded-full border border-accent-line bg-accent-soft px-2.5 py-1 text-xs text-accent-text">{categoryLabel(kudo.category)}</span>
        <span className="pixel text-base text-xp" aria-label={`${kudo.points} points`}>
          +{kudo.points} XP
        </span>
      </header>
      <p className="mt-3 text-[15px] [overflow-wrap:anywhere] whitespace-pre-wrap">{kudo.message}</p>
      {children}
    </article>
  )
}
