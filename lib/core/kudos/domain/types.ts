import type { KudoId, UserId } from '../../shared/ids'
import type { KudoCategory, Reaction } from './kudo'

export interface Kudo {
  readonly id: KudoId
  readonly senderId: UserId
  readonly receiverId: UserId
  readonly points: number
  /** Untrusted text, stored exactly as written. Escaped on render. */
  readonly message: string
  readonly category: KudoCategory
  readonly createdAt: Date
}

export interface KudoPerson {
  readonly id: UserId
  readonly name: string
  readonly avatarUrl: string | null
}

/** A kudo as the Wall shows it. */
export interface KudoFeedItem {
  readonly id: KudoId
  readonly sender: KudoPerson
  readonly receiver: KudoPerson
  readonly points: number
  readonly message: string
  readonly category: KudoCategory
  readonly createdAt: Date
  readonly reactions: Readonly<Record<Reaction, number>>
  /** The reactions the viewer has given to this kudo. */
  readonly myReactions: readonly Reaction[]
}

/**
 * A kudo as anyone may see it, signed in or not: the same public fields as the
 * Wall, without anything about the person looking at it.
 */
export type PublicKudo = Omit<KudoFeedItem, 'myReactions'>

/** A row of the "most thanked this month" leaderboard. */
export interface TopReceiver {
  readonly person: KudoPerson
  /** Points received in the month. */
  readonly points: number
}

/** Position in the feed: newest first, ties broken by id. */
export interface KudoCursor {
  readonly createdAt: Date
  readonly id: KudoId
}

export interface KudoPage {
  readonly items: readonly KudoFeedItem[]
  /** Pass it back as `before` to get the next page; null on the last page. */
  readonly nextCursor: KudoCursor | null
}
