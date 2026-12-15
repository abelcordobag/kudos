/**
 * Demo data from the product brief: 12 people, 30 kudos in the current month,
 * 8 example rewards. Pure: time, time zone and id generation are inputs, so
 * the output is reproducible in tests.
 */
import { DEFAULT_MONTHLY_ALLOWANCE } from '../../../core/allowance/domain/allowance'
import { KUDO_CATEGORIES } from '../../../core/kudos/domain/kudo'
import { EXAMPLE_REWARD_LABEL, RewardType } from '../../../core/rewards/domain/reward'
import { startOfMonth } from '../../../core/shared/calendar'
import { Role } from '../../../core/shared/identity'
import type { appSettings, kudos, rewards, users } from './schema'

export interface DemoDataInput {
  readonly now: Date
  readonly timeZone: string
  readonly newId: () => string
}

export interface DemoData {
  readonly users: (typeof users.$inferInsert)[]
  readonly kudos: (typeof kudos.$inferInsert)[]
  readonly rewards: (typeof rewards.$inferInsert)[]
  readonly settings: typeof appSettings.$inferInsert
}

/**
 * People have fixed ids so a demo reset puts back the same users: a session
 * started before a reset still resolves to its (seeded) user, and the audit
 * trail keeps pointing at the same people. Everything else gets new ids.
 */
const personId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const PEOPLE: readonly { id: string; name: string; role: Role }[] = [
  { id: personId(1), name: 'Ava Thompson', role: Role.Admin },
  { id: personId(2), name: 'Liam Carter', role: Role.Member },
  { id: personId(3), name: 'Sofia Martinez', role: Role.Member },
  { id: personId(4), name: 'Noah Patel', role: Role.Member },
  { id: personId(5), name: 'Mia Chen', role: Role.Member },
  { id: personId(6), name: 'Ethan Brooks', role: Role.Member },
  { id: personId(7), name: 'Isabella Rossi', role: Role.Member },
  { id: personId(8), name: 'Lucas Silva', role: Role.Member },
  { id: personId(9), name: 'Amara Okafor', role: Role.Member },
  { id: personId(10), name: 'Daniel Kim', role: Role.Member },
  { id: personId(11), name: 'Chloe Dubois', role: Role.Member },
  { id: personId(12), name: 'Mateo Garcia', role: Role.Member },
]

const MESSAGES: readonly string[] = [
  'Jumped in at midnight to fix the checkout outage. Customers never noticed. Thank you!',
  'Your walkthrough of the new deploy pipeline finally made it click for me.',
  'Splitting the launch tasks with you made a stressful week feel easy.',
  'You stayed late to polish the client deck and it showed. They loved it.',
  'The trivia break on Friday was exactly what the team needed.',
  'Caught the data migration bug before it reached production. Huge save.',
  'Thanks for pairing with me on the flaky tests and explaining every step.',
  'Great job keeping design and engineering in sync on the onboarding flow.',
  'You answered support tickets all weekend so the rest of us could rest.',
  'Your playlist made the sprint planning marathon actually fun.',
  'Rolled back the bad release in minutes and wrote a clear incident report.',
  'Learned more about SQL indexes from your notes than from any course.',
  'Covered my on-call shift without a second thought. Much appreciated!',
  'Went far beyond the brief with the accessibility audit. Impressive work.',
  'The team lunch you organized brought the new hires right into the group.',
]

/** Points by kudo index. Every sender sends the same value in each round, so nobody exceeds 90 a month. */
const POINTS = [10, 20, 30, 15, 25, 5] as const
const pointsFor = (i: number): number => (i === 6 ? 50 : (POINTS[i % POINTS.length] ?? 10))

const KUDO_COUNT = 30
/** Receiver offsets per round: distinct and never 0, so every sender→receiver pair occurs at most once. */
const ROUND_OFFSETS = [1, 5, 9] as const

const REWARDS: readonly Omit<typeof rewards.$inferInsert, 'id' | 'createdAt' | 'updatedAt' | 'label'>[] = [
  { name: 'Kudos T-shirt', description: 'Soft cotton tee with the team logo.', cost: 150, type: RewardType.Merch, stock: 25 },
  { name: 'Insulated mug', description: 'Keeps your coffee hot through the longest standup.', cost: 80, type: RewardType.Merch, stock: 40 },
  { name: 'Sticker pack', description: 'A set of team stickers for your laptop.', cost: 40, type: RewardType.Merch, stock: null },
  { name: 'Team hoodie', description: 'Warm hoodie for chilly office days.', cost: 300, type: RewardType.Merch, stock: 10 },
  { name: 'Half day off', description: 'An afternoon to recharge, scheduled with your manager.', cost: 500, type: RewardType.DayOff, stock: null },
  { name: 'Coffee shop gift card', description: 'A gift card for your favorite coffee place.', cost: 100, type: RewardType.GiftCard, stock: null },
  { name: 'Bookstore gift card', description: 'Pick any book you have been meaning to read.', cost: 250, type: RewardType.GiftCard, stock: null },
  { name: 'Cash bonus', description: 'A one-time bonus paid with payroll.', cost: 1000, type: RewardType.Cash, stock: null },
]

const DAY_MS = 24 * 60 * 60 * 1000

const emailOf = (name: string): string => `${name.toLowerCase().replaceAll(' ', '.')}@example.com`

export const buildDemoData = ({ now, timeZone, newId }: DemoDataInput): DemoData => {
  const monthStart = startOfMonth(now, timeZone).getTime()
  const span = Math.max(0, now.getTime() - monthStart)
  const createdAt = new Date(monthStart - 30 * DAY_MS)

  const people = PEOPLE.map((person) => ({
    id: person.id,
    name: person.name,
    email: emailOf(person.name),
    role: person.role,
    avatarUrl: null,
    createdAt,
  }))

  const kudoRows = Array.from({ length: KUDO_COUNT }, (_, i) => {
    const senderIndex = i % people.length
    const round = Math.floor(i / people.length)
    const receiverIndex = (senderIndex + (ROUND_OFFSETS[round] ?? 1)) % people.length
    const sender = people[senderIndex]
    const receiver = people[receiverIndex]
    if (!sender || !receiver) throw new Error('demo data: person index out of range')
    return {
      id: newId(),
      senderId: sender.id,
      receiverId: receiver.id,
      points: pointsFor(i),
      message: MESSAGES[i % MESSAGES.length] ?? 'Thank you!',
      category: KUDO_CATEGORIES[i % KUDO_CATEGORIES.length] ?? 'great_teamwork',
      // Spread between the start of the month (company time zone) and now.
      createdAt: new Date(monthStart + Math.floor((span * (i + 0.5)) / KUDO_COUNT)),
    }
  })

  const rewardRows = REWARDS.map((reward) => ({
    ...reward,
    id: newId(),
    label: EXAMPLE_REWARD_LABEL,
    active: true,
    createdAt,
    updatedAt: createdAt,
  }))

  return {
    users: people,
    kudos: kudoRows,
    rewards: rewardRows,
    settings: { id: 1, monthlyAllowance: DEFAULT_MONTHLY_ALLOWANCE, updatedAt: createdAt },
  }
}
