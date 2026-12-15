import type { KudoFeedItemDto } from '@/app/_server/kudos'
import { KUDO_CATEGORY_LABELS } from '@/lib/core/kudos/domain/kudo'
import { Avatar } from '../Avatar'
import { formatKudoDate } from '../wall/format'

/**
 * The caller's kudos on one side, newest first: who it was with, points,
 * category, date and message. Names and messages are rendered as text.
 */
export function KudoList({
  side,
  page,
  timeZone,
}: {
  side: 'received' | 'given'
  page: { readonly items: readonly KudoFeedItemDto[]; readonly nextCursor: string | null } | null
  timeZone: string
}) {
  const titleId = `kudos-${side}-title`
  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-[20px] border border-line bg-surface p-5" data-testid={`kudos-${side}`}>
      <h2 id={titleId} className="mb-3 font-display text-lg">
        {side === 'received' ? 'Kudos received' : 'Kudos given'}
      </h2>
      {page === null ? (
        <p className="text-sm text-muted">These kudos could not be loaded. Please reload the page.</p>
      ) : page.items.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-line p-5 text-center text-sm text-muted">
          {side === 'received' ? 'No kudos received yet. They will show up here when a teammate thanks you.' : 'You have not given kudos yet. Thank someone from the Wall.'}
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {page.items.map((kudo) => {
              const other = side === 'received' ? kudo.sender : kudo.receiver
              return (
                <li key={kudo.id} className="flex items-start gap-3 border-t border-line-soft pt-3">
                  <Avatar id={other.id} name={other.name} url={other.avatarUrl} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="sr-only">{side === 'received' ? 'From ' : 'To '}</span>
                      <b>{other.name}</b>{' '}
                      <span className="text-muted">
                        · {KUDO_CATEGORY_LABELS[kudo.category]} · {formatKudoDate(kudo.createdAt, timeZone)}
                      </span>
                    </p>
                    <p className="text-sm break-words text-ink-soft">{kudo.message}</p>
                  </div>
                  <span className={`pixel text-sm whitespace-nowrap ${side === 'received' ? 'text-xp' : 'text-muted'}`}>
                    {side === 'received' ? `+${kudo.points}` : `-${kudo.points}`}
                    <span className="sr-only"> points</span>
                  </span>
                </li>
              )
            })}
          </ul>
          {page.nextCursor && <p className="mt-3 text-[13px] text-muted">Showing your latest {page.items.length}.</p>}
        </>
      )}
    </section>
  )
}
