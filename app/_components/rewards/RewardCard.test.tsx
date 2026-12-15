import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { RewardDto } from '@/app/_server/welcome'
import { shopType } from '@/app/_server/shop'
import { EXAMPLE_REWARD_LABEL } from '@/lib/core/rewards/domain/reward'
import { RewardCard } from './RewardCard'
import type { CardState } from './shop'

const shirt: RewardDto = {
  id: 'r-shirt',
  name: 'Kudos <b>T-shirt</b>',
  description: 'Soft <script>alert(1)</script> tee',
  cost: 150,
  type: 'merch',
  stock: 25,
  label: EXAMPLE_REWARD_LABEL,
}

const render = (state: CardState, reward: RewardDto = shirt) =>
  renderToStaticMarkup(<RewardCard reward={reward} state={state} selected={false} onRedeem={() => {}} />)

const buttonOf = (html: string) => /<button[^>]*>[^<]*<\/button>/.exec(html)?.[0] ?? ''

describe('RewardCard', () => {
  it('shows the cost, the stock and the company label on every card', () => {
    const html = render({ kind: 'redeem' })
    expect(html).toContain('150 XP')
    expect(html).toContain('25 left')
    expect(html).toContain(EXAMPLE_REWARD_LABEL)
    expect(html).toContain('EXAMPLE')
  })

  it('renders names and descriptions as escaped text', () => {
    const html = render({ kind: 'redeem' })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('offers an enabled Redeem button when the reward can be requested', () => {
    const button = buttonOf(render({ kind: 'redeem' }))
    expect(button).toContain('>Redeem<')
    expect(button).not.toContain('disabled')
  })

  it.each([
    [{ kind: 'needMore', missing: 60 } as const, 'Need 60 more XP'],
    [{ kind: 'outOfStock' } as const, 'Out of stock'],
    [{ kind: 'unknownBalance' } as const, 'Balance unavailable'],
  ])('disables the button and says why: %o', (state, text) => {
    const button = buttonOf(render(state))
    expect(button).toContain('disabled')
    expect(button).toContain(`>${text}<`)
    expect(button).not.toContain('>Redeem<')
  })

  it('omits the example marks when the company set no label', () => {
    const html = render({ kind: 'redeem' }, { ...shirt, label: null, stock: null })
    expect(html).not.toContain('EXAMPLE')
    expect(html).toContain('Unlimited')
  })
})

describe('shopType', () => {
  it('accepts only known reward types', () => {
    expect([shopType('gift_card'), shopType('car'), shopType(undefined), shopType(['merch'])]).toEqual(['gift_card', undefined, undefined, undefined])
  })
})
