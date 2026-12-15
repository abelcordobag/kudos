import type { ReactNode } from 'react'
import type { RewardDto } from '@/app/_server/welcome'
import type { RewardType } from '@/lib/core/rewards/domain/reward'
import { CashIcon, GiftIcon, ShirtIcon, SunIcon } from '../icons'
import { type CardState, stockText } from './shop'

const ICONS: Record<RewardType, (p: { size?: number }) => ReactNode> = {
  day_off: SunIcon,
  cash: CashIcon,
  merch: ShirtIcon,
  gift_card: GiftIcon,
}

const unavailableText = (state: Exclude<CardState, { kind: 'redeem' }>): string =>
  state.kind === 'needMore' ? `Need ${state.missing} more XP` : state.kind === 'outOfStock' ? 'Out of stock' : 'Balance unavailable'

const disabledButton = 'min-h-[42px] rounded-full border border-dashed border-line p-2.5 text-sm text-muted'

/** One reward of the shop. Names and descriptions are rendered as text. */
export function RewardCard({
  reward,
  state,
  selected,
  onRedeem,
}: {
  reward: RewardDto
  state: CardState
  selected: boolean
  onRedeem: () => void
}) {
  const Icon = ICONS[reward.type]
  const titleId = `reward-${reward.id}`
  return (
    <article
      aria-labelledby={titleId}
      data-testid="reward-card"
      className={`flex flex-col gap-2.5 rounded-[18px] border bg-surface p-[18px] ${selected ? 'border-accent' : 'border-line'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent-text">
          <Icon size={22} />
        </div>
        {reward.label !== null && <span className="pixel rounded-full border border-line px-2 py-[3px] text-[10px] text-muted">EXAMPLE</span>}
      </div>
      <div>
        <h2 id={titleId} className="font-semibold">
          {reward.name}
        </h2>
        <p className="text-[13px] text-muted">{reward.description}</p>
        {reward.label !== null && <p className="mt-1 text-xs text-muted">{reward.label}</p>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="pixel text-lg text-xp">{reward.cost} XP</span>
        <span className="text-xs text-muted">{stockText(reward.stock)}</span>
      </div>
      {state.kind === 'redeem' ? (
        <button
          type="button"
          onClick={onRedeem}
          aria-label={`Redeem ${reward.name}`}
          aria-pressed={selected}
          className={`min-h-[42px] rounded-full border border-accent p-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            selected ? 'bg-accent text-on-accent' : 'text-accent-text hover:bg-accent-soft'
          }`}
        >
          Redeem
        </button>
      ) : (
        <button type="button" disabled aria-label={`${unavailableText(state)}: ${reward.name}`} className={disabledButton}>
          {unavailableText(state)}
        </button>
      )}
    </article>
  )
}
