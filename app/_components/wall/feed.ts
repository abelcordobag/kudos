import type { KudoFeedItemDto } from '@/app/_server/kudos'
import type { Reaction } from '@/lib/core/kudos/domain/kudo'

/**
 * Applies the server's answer to a reaction toggle: `active` is the state the
 * server stored. Idempotent, so a repeated answer never double-counts.
 */
export function applyReaction(
  items: readonly KudoFeedItemDto[],
  kudoId: string,
  reaction: Reaction,
  active: boolean,
): readonly KudoFeedItemDto[] {
  return items.map((item) => {
    if (item.id !== kudoId) return item
    const had = item.myReactions.includes(reaction)
    if (had === active) return item
    return {
      ...item,
      reactions: { ...item.reactions, [reaction]: Math.max(0, item.reactions[reaction] + (active ? 1 : -1)) },
      myReactions: active ? [...item.myReactions, reaction] : item.myReactions.filter((r) => r !== reaction),
    }
  })
}

/** Adds the next page below the loaded items, skipping any already shown. */
export function appendPage(items: readonly KudoFeedItemDto[], next: readonly KudoFeedItemDto[]): readonly KudoFeedItemDto[] {
  const shown = new Set(items.map((item) => item.id))
  return [...items, ...next.filter((item) => !shown.has(item.id))]
}
