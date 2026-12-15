/**
 * Demo data from the product brief: 12 people, 30 kudos in the current month
 * (plus 24 last month, so some people can afford the dearer rewards),
 * 8 example rewards. Pure: time, time zone and id generation are inputs, so
 * the output is reproducible in tests.
 */
import { DEFAULT_MONTHLY_ALLOWANCE } from '../../../core/allowance/domain/allowance'
import { KUDO_CATEGORIES } from '../../../core/kudos/domain/kudo'
import { EXAMPLE_REWARD_LABEL, RewardType } from '../../../core/rewards/domain/reward'
import { startOfMonth } from '../../../core/shared/calendar'
import { Role } from '../../../core/shared/identity'
import type { appSettings, kudos, rewards, users } from './schema'

/**
 * Version of the seed below. Bump it with every change to the seeded people,
 * kudos, rewards or settings: on boot, a public demo whose stored data has
 * another version restores the seed at once instead of waiting for the next
 * periodic reset. The seed's fingerprint test fails until it is bumped.
 */
export const DEMO_SEED_VERSION = 3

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

/**
 * The seeded kudos, by person number (1 = Ava … 12 = Mateo): [sender, receiver, points].
 *
 * Last month: 24 kudos that build up received XP (XP never expires), so the
 * shop shows more than its cheapest rewards. This month: 30 kudos, and every
 * sender keeps at least 45 points to give.
 *
 * Received in total: Amara 505 (can redeem the half day off), Sofia 305 and
 * Mia 305 (the 300 XP hoodie); everyone else stays at 60 or less, so their
 * dearer cards are disabled. Each sender gives at most 100 a month, never to
 * themselves, and each sender→receiver pair occurs at most once per month.
 */
const LAST_MONTH: readonly (readonly [number, number, number])[] = [
  [1, 9, 50], [2, 9, 50], [3, 5, 50], [4, 9, 50], [11, 3, 50], [6, 9, 50],
  [7, 9, 50], [12, 3, 50], [8, 9, 50], [9, 3, 50], [10, 9, 50], [5, 3, 40],
  [11, 5, 40], [12, 5, 40], [2, 5, 40], [4, 8, 30], [6, 10, 30], [7, 11, 25],
  [1, 4, 30], [8, 7, 20], [10, 6, 25], [9, 12, 30], [3, 2, 20], [5, 1, 15],
]
const THIS_MONTH: readonly (readonly [number, number, number])[] = [
  [2, 9, 35], [3, 9, 30], [5, 3, 30], [8, 5, 25], [4, 9, 25], [7, 3, 25],
  [1, 8, 20], [12, 9, 25], [10, 3, 20], [4, 5, 25], [11, 9, 20], [2, 10, 15],
  [7, 5, 20], [6, 9, 20], [1, 3, 20], [3, 6, 15], [6, 5, 20], [9, 3, 20],
  [11, 5, 20], [5, 7, 15], [10, 5, 25], [9, 2, 20], [12, 11, 20], [8, 12, 15],
  [10, 1, 10], [7, 4, 10], [11, 8, 10], [6, 7, 10], [12, 2, 10], [8, 10, 10],
]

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

  // Last month in the company time zone: from its first instant up to this month's.
  const lastMonthStart = startOfMonth(new Date(monthStart - 1), timeZone).getTime()
  const lastMonthSpan = monthStart - lastMonthStart

  const kudo = ([from, to, points]: readonly [number, number, number], i: number, at: number) => {
    const sender = people[from - 1]
    const receiver = people[to - 1]
    if (!sender || !receiver) throw new Error('demo data: person number out of range')
    return {
      id: newId(),
      senderId: sender.id,
      receiverId: receiver.id,
      points,
      message: MESSAGES[i % MESSAGES.length] ?? 'Thank you!',
      category: KUDO_CATEGORIES[i % KUDO_CATEGORIES.length] ?? 'great_teamwork',
      createdAt: new Date(at),
    }
  }

  const kudoRows = [
    // Spread over last month, one every day or so.
    ...LAST_MONTH.map((row, i) => kudo(row, i + 3, lastMonthStart + Math.floor((lastMonthSpan * (i + 0.5)) / LAST_MONTH.length))),
    // Spread between the start of this month (company time zone) and now.
    ...THIS_MONTH.map((row, i) => kudo(row, i, monthStart + Math.floor((span * (i + 0.5)) / THIS_MONTH.length))),
  ]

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
