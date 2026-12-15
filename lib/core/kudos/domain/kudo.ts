/**
 * Kudo vocabulary from the product brief. Stored values are stable slugs;
 * labels are what the UI shows.
 */
export const KudoCategory = {
  SavedTheDay: 'saved_the_day',
  TaughtMeSomething: 'taught_me_something',
  GreatTeamwork: 'great_teamwork',
  AboveAndBeyond: 'above_and_beyond',
  MadeWorkFun: 'made_work_fun',
} as const
export type KudoCategory = (typeof KudoCategory)[keyof typeof KudoCategory]
export const KUDO_CATEGORIES: readonly KudoCategory[] = Object.values(KudoCategory)

export const KUDO_CATEGORY_LABELS: Readonly<Record<KudoCategory, string>> = {
  saved_the_day: 'Saved the day',
  taught_me_something: 'Taught me something',
  great_teamwork: 'Great teamwork',
  above_and_beyond: 'Above and beyond',
  made_work_fun: 'Made work fun',
}

export const KUDO_POINTS_MIN = 5
export const KUDO_POINTS_MAX = 50
export const KUDO_MESSAGE_MAX_LENGTH = 280
export const KUDOS_PER_RECEIVER_PER_DAY_MAX = 3

export const Reaction = {
  Clap: 'clap',
  Heart: 'heart',
  Rocket: 'rocket',
} as const
export type Reaction = (typeof Reaction)[keyof typeof Reaction]
export const REACTIONS: readonly Reaction[] = Object.values(Reaction)

export const REACTION_EMOJI: Readonly<Record<Reaction, string>> = {
  clap: '👏',
  heart: '❤️',
  rocket: '🚀',
}

export const isKudoCategory = (value: string): value is KudoCategory => (KUDO_CATEGORIES as readonly string[]).includes(value)
export const isReaction = (value: string): value is Reaction => (REACTIONS as readonly string[]).includes(value)
