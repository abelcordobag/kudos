import type { KudoCategory } from '../../kudos/domain/kudo'
import { testUserId } from '../../shared/testing/identity'
import type { RecapKudo, RecapPerson } from '../domain/recap'

export const person = (name: string): RecapPerson => ({ id: testUserId(`u-${name.toLowerCase()}`), name })

let sequence = 0

/** A kudo for recap tests; `at` is an ISO instant. */
export const recapKudo = (
  from: string,
  to: string,
  at: string,
  over: Partial<Omit<RecapKudo, 'sender' | 'receiver' | 'createdAt'>> & { category?: KudoCategory } = {},
): RecapKudo => ({
  id: `k-${++sequence}`,
  sender: person(from),
  receiver: person(to),
  points: 10,
  category: 'great_teamwork',
  message: `Thanks ${to}, from ${from} (${sequence})`,
  createdAt: new Date(at),
  reactions: 0,
  ...over,
})
