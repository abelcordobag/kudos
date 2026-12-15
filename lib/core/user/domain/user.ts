import type { Role } from '../../shared/identity'
import type { UserId } from '../../shared/ids'

export interface User {
  readonly id: UserId
  readonly name: string
  readonly email: string
  /** Stored as data for policies to read; nothing authorizes by looking at it directly. */
  readonly role: Role
  /** Null when the person has no picture: the UI shows initials. */
  readonly avatarUrl: string | null
}

/** What anyone may see in the people picker: no email, no role. */
export interface UserDirectoryEntry {
  readonly id: UserId
  readonly name: string
  readonly avatarUrl: string | null
}
