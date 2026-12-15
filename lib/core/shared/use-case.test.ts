// The use-case contract, shown on a sample use-case: it asks the
// IdentityProvider who is calling and a policy what they may do, reads time
// from the Clock, and returns err(...) for every expected failure instead of
// throwing. Ports are faked with hand-written objects; no module is mocked.
import { describe, expect, it } from 'vitest'
import type { Clock } from './clock'
import { UnauthorizedError, ValidationError, type InfrastructureError } from './errors'
import { Role, type Caller, type IdentityProvider } from './identity'
import { UserId } from './ids'
import { err, ok, type Result } from './result'
import { FixedClock } from './testing/FixedClock'

// --- sample ports and use-case ----------------------------------------------
interface Announcement {
  readonly authorId: UserId
  readonly text: string
  readonly postedAt: Date
}

interface AnnouncementPolicy {
  can(caller: Caller, action: 'post'): boolean
}

interface AnnouncementRepository {
  insert(announcement: Announcement): Promise<Result<Announcement, InfrastructureError>>
}

type PostAnnouncementError = UnauthorizedError | ValidationError | InfrastructureError

class PostAnnouncement {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: AnnouncementPolicy,
    private readonly announcements: AnnouncementRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { readonly text: string }): Promise<Result<Announcement, PostAnnouncementError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller

    if (!this.policy.can(caller.value, 'post')) {
      return err(new UnauthorizedError('Not allowed to post announcements'))
    }

    const text = input.text.trim()
    if (text.length === 0) return err(new ValidationError('Text is required', 'text'))
    if (text.length > 280) return err(new ValidationError('Text is too long', 'text'))

    return this.announcements.insert({ authorId: caller.value.id, text, postedAt: this.clock.now() })
  }
}

// --- fakes --------------------------------------------------------------------
const brandedUser = (raw: string): UserId => {
  const id = UserId(raw)
  if (!id.ok) throw new Error(`bad test id: ${raw}`)
  return id.value
}

const admin: Caller = { id: brandedUser('u-admin'), role: Role.Admin }
const member: Caller = { id: brandedUser('u-member'), role: Role.Member }
const at = new Date('2026-01-31T23:59:59Z')

const adminsOnly: AnnouncementPolicy = {
  can: (caller, action) => action === 'post' && caller.role === Role.Admin,
}

const setup = (over: { identity?: IdentityProvider; policy?: AnnouncementPolicy } = {}) => {
  const saved: Announcement[] = []
  const announcements: AnnouncementRepository = {
    insert: async (announcement) => {
      saved.push(announcement)
      return ok(announcement)
    },
  }
  const identity: IdentityProvider = over.identity ?? { current: async () => ok(admin) }
  const clock = new FixedClock(at)
  const useCase = new PostAnnouncement(identity, over.policy ?? adminsOnly, announcements, clock)
  return { useCase, saved, clock }
}

describe('sample use-case (the contract every use-case follows)', () => {
  it('stores the trimmed text with the caller as author and the clock time', async () => {
    const { useCase, saved } = setup()

    const result = await useCase.execute({ text: '  Offsite on Friday  ' })

    expect(result).toEqual({ ok: true, value: { authorId: admin.id, text: 'Offsite on Friday', postedAt: at } })
    expect(saved).toEqual([{ authorId: admin.id, text: 'Offsite on Friday', postedAt: at }])
  })

  it('reads time from the Clock port', async () => {
    const { useCase, clock } = setup()
    const later = new Date('2026-02-01T00:00:00Z')
    clock.set(later)

    const result = await useCase.execute({ text: 'New month' })

    expect(result.ok && result.value.postedAt).toEqual(later)
  })

  it('returns Unauthorized, without throwing or storing, when there is no caller', async () => {
    const { useCase, saved } = setup({
      identity: { current: async () => err(new UnauthorizedError('No session')) },
    })

    const result = await useCase.execute({ text: 'hello' })

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(saved).toHaveLength(0)
  })

  it('returns Unauthorized, without throwing or storing, when the policy denies', async () => {
    const { useCase, saved } = setup({ identity: { current: async () => ok(member) } })

    const result = await useCase.execute({ text: 'hello' })

    expect(result.ok === false && result.error._tag).toBe('Unauthorized')
    expect(saved).toHaveLength(0)
  })

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['too long', 'x'.repeat(281)],
  ])('returns Validation, without throwing or storing, for %s text', async (_label, text) => {
    const { useCase, saved } = setup()

    const result = await useCase.execute({ text })

    expect(result.ok === false && result.error._tag).toBe('Validation')
    expect(saved).toHaveLength(0)
  })
})
