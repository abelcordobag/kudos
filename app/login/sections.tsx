import type { ComponentType } from 'react'
import type { GameRulesDto, PublicKudoDto, RewardDto, TopReceiverDto } from '@/app/_server/welcome'
import { EXAMPLE_REWARD_LABEL, type RewardType } from '@/lib/core/rewards/domain/reward'
import { Avatar } from '../_components/Avatar'
import { CashIcon, ClapIcon, FlowArrow, GiftIcon, LoveIcon, RocketIcon, ShirtIcon, SunIcon } from '../_components/icons'
import { categoryLabel } from '../_components/wall/KudoCard'
import { medal } from '../_components/wall/TopReceivers'
import { formatKudoDate } from '../_components/wall/format'

// The welcome page's sections. Display only: every number comes from a use-case.

const card = 'rounded-[20px] border bg-surface px-[18px] py-3.5'

export function RuleNumbers({ rules }: { rules: GameRulesDto }) {
  const numbers = [
    [String(rules.monthlyAllowance), 'points to give each month'],
    [`${rules.pointsMin}–${rules.pointsMax}`, 'points per kudo'],
    [String(rules.kudosPerReceiverPerDay), 'kudos per teammate a day'],
  ] as const
  return (
    <dl className="flex flex-wrap gap-3" aria-label="The rules">
      {numbers.map(([value, label]) => (
        <div key={label} className="flex flex-col-reverse rounded-[14px] border border-line bg-surface px-3.5 py-2.5">
          <dt className="text-[13px] text-muted">{label}</dt>
          <dd className="pixel text-lg text-accent-text">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** "Latest on the Wall". `undefined`: it could not be loaded; `null`: there are no kudos yet. */
export function LatestKudo({ kudo, timeZone }: { kudo: PublicKudoDto | null | undefined; timeZone: string }) {
  return (
    <section aria-labelledby="latest-title" className={`glow ${card} border-accent-line`} data-testid="latest-kudo">
      <div className="flex items-center justify-between gap-3">
        <h2 id="latest-title" className="pixel text-xs text-accent-text">
          LATEST ON THE WALL
        </h2>
        {kudo && <span className="pixel text-xl text-xp">+{kudo.points} XP</span>}
      </div>
      {kudo === undefined && <p className="mt-3 text-sm text-muted">The latest kudo could not be loaded.</p>}
      {kudo === null && <p className="mt-3 text-sm text-muted">No kudos yet. Be the first to give one!</p>}
      {kudo && (
        <>
          <div className="mt-3 flex items-center gap-3">
            <Avatar id={kudo.sender.id} name={kudo.sender.name} url={kudo.sender.avatarUrl} size={40} />
            <FlowArrow width={28} />
            <Avatar id={kudo.receiver.id} name={kudo.receiver.name} url={kudo.receiver.avatarUrl} size={40} />
            <div className="min-w-0 text-[15px] leading-snug">
              <p>
                <b className="font-semibold">{kudo.sender.name}</b> <span className="text-muted">to</span> <b className="font-semibold">{kudo.receiver.name}</b>
              </p>
              <p className="text-[13px] text-muted">
                {categoryLabel(kudo.category)} · <time dateTime={kudo.createdAt}>{formatKudoDate(kudo.createdAt, timeZone)}</time>
              </p>
            </div>
          </div>
          {/* Untrusted text: a React text node, escaped. */}
          <p className="mt-2.5 line-clamp-2 text-[15px] [overflow-wrap:anywhere]">“{kudo.message}”</p>
          <ul className="mt-2.5 flex gap-2 text-xs text-ink-soft" aria-label="Reactions">
            {(
              [
                ['Clap', ClapIcon, kudo.reactions.clap],
                ['Love', LoveIcon, kudo.reactions.heart],
                ['Rocket', RocketIcon, kudo.reactions.rocket],
              ] as const
            ).map(([name, Icon, count]) => (
              <li key={name} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1" aria-label={`${name} (${count})`}>
                <Icon size={13} />
                {count}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

const REWARD_ICONS: Readonly<Record<RewardType, ComponentType<{ size?: number }>>> = {
  day_off: SunIcon,
  cash: CashIcon,
  merch: ShirtIcon,
  gift_card: GiftIcon,
}

/** The compact reward shop: the real catalog, marked as examples. `null`: it could not be loaded. */
export function RewardShop({ rewards }: { rewards: readonly RewardDto[] | null }) {
  const allExamples = rewards !== null && rewards.length > 0 && rewards.every((r) => r.label !== null)
  return (
    <section id="shop" aria-labelledby="shop-title" className={`${card} flex flex-col gap-2.5 border-line`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="shop-title" className="pixel text-xs text-accent-text">
          REWARD SHOP · CASH IN YOUR XP
        </h2>
        {allExamples && <span className="pixel shrink-0 text-[10px] text-muted">EXAMPLE PRIZES</span>}
      </div>
      {rewards === null && <p className="text-sm text-muted">The rewards could not be loaded.</p>}
      {rewards?.length === 0 && <p className="text-sm text-muted">No rewards in the catalog yet.</p>}
      {rewards && rewards.length > 0 && (
        <ul className="grid grid-cols-2 gap-1.5" aria-label="Rewards">
          {rewards.map((reward) => {
            const Icon = REWARD_ICONS[reward.type]
            return (
              <li
                key={reward.id}
                title={[reward.description, reward.label].filter(Boolean).join(' · ')}
                className="flex min-w-0 items-center gap-2.5 rounded-xl border border-line-soft bg-sunken px-2.5 py-1"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-text">
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] leading-snug font-semibold">{reward.name}</span>
                  <span className="pixel block text-xs leading-snug text-xp">{reward.cost} XP</span>
                  {reward.label && <span className="sr-only">{reward.label === EXAMPLE_REWARD_LABEL ? 'Example reward' : reward.label}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-xs text-muted">Demo prizes. Your company sets the real catalog and rules.</p>
    </section>
  )
}

/** The top receivers this month as a podium: 2nd, 1st, 3rd. `null`: it could not be loaded. */
export function Podium({ ranking }: { ranking: readonly TopReceiverDto[] | null }) {
  if (ranking === null) return <p className="text-muted">The leaderboard could not be loaded.</p>
  if (ranking.length === 0) return <p className="text-muted">No kudos yet this month. The podium is open.</p>
  const heights = ['h-[170px]', 'h-[130px]', 'h-[105px]']
  // In reading order 1, 2, 3; shown as a podium: 2nd, 1st, 3rd.
  const podiumSpot = ['order-2', 'order-1', 'order-3']
  return (
    <ol className="flex items-end gap-3" aria-label="Top receivers this month">
      {ranking.slice(0, 3).map((person, i) => {
        return (
          <li key={person.id} className={`flex flex-1 flex-col items-center gap-2 ${podiumSpot[i]}`}>
            <Avatar id={person.id} name={person.name} size={56} />
            <span className="text-center text-[15px] font-semibold">{person.name}</span>
            <div
              className={`flex w-full flex-col items-center rounded-t-xl border border-t-[3px] border-line bg-surface pt-3 ${heights[i]} ${
                i === 0 ? 'border-t-gold' : i === 1 ? 'border-t-silver' : 'border-t-bronze'
              }`}
            >
              <span className={`pixel text-[28px] leading-none ${medal(i + 1)}`}>
                <span className="sr-only">Place </span>
                {i + 1}
              </span>
              <span className="mt-1 text-[13px] text-muted">{person.points} XP</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
