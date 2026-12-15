import type { TopReceiverDto } from '@/app/_server/welcome'
import { Avatar } from '../Avatar'

/** How many people the Wall's side column ranks. */
export const WALL_TOP_RECEIVERS = 5

/** Medal colors for places 1–3 (tokens), muted after that. */
export const medal = (place: number) => ['text-gold', 'text-silver', 'text-bronze'][place - 1] ?? 'text-muted'

/** "Most thanked this month" as a ranked list (Wall side column). */
export function TopReceivers({ ranking }: { ranking: readonly TopReceiverDto[] | null }) {
  if (ranking === null) return <p className="mt-3 text-sm text-muted">The ranking could not be loaded.</p>
  if (ranking.length === 0) return <p className="mt-3 text-sm text-muted">No kudos yet this month.</p>
  return (
    <ol className="mt-3 flex flex-col gap-2.5" aria-label="Most thanked this month">
      {ranking.map((person, i) => (
        <li key={person.id} className="flex items-center gap-2.5 text-sm">
          <span className={`pixel w-[18px] ${medal(i + 1)}`}>{i + 1}</span>
          <Avatar id={person.id} name={person.name} url={person.avatarUrl} size={28} />
          <span className="min-w-0 flex-1 truncate">{person.name}</span>
          <span className="pixel text-xs text-ink-soft">{person.points} XP</span>
        </li>
      ))}
    </ol>
  )
}
