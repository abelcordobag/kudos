import { describe, expect, it } from 'vitest'
import type { KudoFeedItemDto } from '@/app/_server/kudos'
import { applyReaction, appendPage } from './feed'
import { checkKudoForm } from './kudoForm'
import { messageFor } from './messages'

const item = (id: string, over: Partial<KudoFeedItemDto> = {}): KudoFeedItemDto => ({
  id,
  sender: { id: 'u-a', name: 'Ana', avatarUrl: null },
  receiver: { id: 'u-b', name: 'Ben', avatarUrl: null },
  points: 10,
  message: 'Thanks',
  category: 'great_teamwork',
  createdAt: '2026-12-14T15:00:00.000Z',
  reactions: { clap: 2, heart: 0, rocket: 1 },
  myReactions: [],
  ...over,
})

describe('messageFor', () => {
  it.each([
    [{ tag: 'SelfKudo', message: 'x' }, "You can't give kudos to yourself.", 'receiverId'],
    [{ tag: 'DailyLimitReached', message: 'x' }, "You've reached 3 kudos to this person today. Try again tomorrow.", 'receiverId'],
    [{ tag: 'AllowanceExceeded', message: 'You have 10 points left to give this month' }, 'Not enough allowance: You have 10 points left to give this month.', 'points'],
    [{ tag: 'Validation', message: 'Message is required', field: 'message' }, 'Message is required', 'message'],
  ])('words %o', (error, text, field) => {
    expect(messageFor(error)).toEqual({ text, field })
  })

  it('asks to sign in again when the session has ended', () => {
    expect(messageFor({ tag: 'Unauthorized', message: 'Sign in to continue' })).toEqual({ text: 'Your session has ended.', signIn: true })
  })

  it('never shows the text of an unknown or infrastructure error', () => {
    expect(messageFor({ tag: 'Infrastructure', message: 'SQLITE_BUSY /secret' }).text).toBe('Something went wrong. Please try again.')
    expect(messageFor({ tag: 'Whatever', message: 'internal' }).text).toBe('Something went wrong. Please try again.')
  })
})

describe('applyReaction', () => {
  it('adds the reaction and one to the count when the server says active', () => {
    const [updated] = applyReaction([item('k-1')], 'k-1', 'heart', true)

    expect(updated).toMatchObject({ reactions: { clap: 2, heart: 1, rocket: 1 }, myReactions: ['heart'] })
  })

  it('removes it and one from the count when the server says inactive', () => {
    const [updated] = applyReaction([item('k-1', { myReactions: ['clap'] })], 'k-1', 'clap', false)

    expect(updated).toMatchObject({ reactions: { clap: 1 }, myReactions: [] })
  })

  it('does not count twice when the answer matches what is shown, and leaves other kudos alone', () => {
    const items = [item('k-1', { myReactions: ['rocket'] }), item('k-2')]

    expect(applyReaction(items, 'k-1', 'rocket', true)).toEqual(items)
    expect(applyReaction(items, 'k-1', 'clap', true)[1]).toBe(items[1])
  })
})

describe('appendPage', () => {
  it('appends the next page without repeating kudos already shown', () => {
    expect(appendPage([item('k-1'), item('k-2')], [item('k-2'), item('k-3')]).map((i) => i.id)).toEqual(['k-1', 'k-2', 'k-3'])
  })
})

describe('checkKudoForm', () => {
  const valid = { receiverId: 'u-b', points: 10, category: 'great_teamwork', message: 'Thanks!' }

  it('accepts a valid kudo', () => {
    expect(checkKudoForm(valid)).toEqual({})
  })

  it.each([
    [{ receiverId: '' }, 'receiverId'],
    [{ points: 4 }, 'points'],
    [{ points: 51 }, 'points'],
    [{ points: 7.5 }, 'points'],
    [{ category: 'nope' }, 'category'],
    [{ message: '   ' }, 'message'],
    [{ message: '😀'.repeat(281) }, 'message'],
  ])('flags %o', (change, field) => {
    expect(Object.keys(checkKudoForm({ ...valid, ...change }))).toEqual([field])
  })

  it('counts characters as code points, like the server: 280 emoji are fine', () => {
    expect(checkKudoForm({ ...valid, message: '😀'.repeat(280) })).toEqual({})
  })
})
