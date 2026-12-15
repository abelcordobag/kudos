import { makeContainer } from '@/lib/infra/composition/container'
import { Avatar } from '../../_components/Avatar'
import { Balances } from '../../_components/profile/Balances'
import { KudoList } from '../../_components/profile/KudoList'
import { MyRequests } from '../../_components/profile/MyRequests'
import { handleGetRemainingAllowance } from '../../_server/allowance'
import { handleListKudos } from '../../_server/kudos'
import { handleListMyRedemptions } from '../../_server/redemption'
import { requireSignedIn } from '../../_shell/currentUser'
import { myPoints } from '../../_shell/myPoints'

export const metadata = { title: 'My profile · Kudos' }

/** How many of each side's kudos the profile shows. */
const PROFILE_KUDOS = 10

/**
 * The caller's own profile. Every figure comes from a use-case that reads the
 * caller from the IdentityProvider; nothing here takes a person id.
 */
export default async function ProfilePage() {
  const me = await requireSignedIn()
  const container = makeContainer()
  const [allowance, points, requests, received, given] = await Promise.all([
    handleGetRemainingAllowance(container.getRemainingAllowance),
    myPoints(),
    handleListMyRedemptions(container.listMyRedemptions),
    handleListKudos(container.listKudos, { mine: 'received', limit: PROFILE_KUDOS }),
    handleListKudos(container.listKudos, { mine: 'given', limit: PROFILE_KUDOS }),
  ])
  const timeZone = container.config.timeZone
  const user = me.kind === 'signedIn' ? me.user : null

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="player-title" className="glow flex flex-wrap items-center gap-6 rounded-[22px] border border-accent-line bg-surface p-6">
        {user && <Avatar id={user.id} name={user.name} url={user.avatarUrl} size={88} />}
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
          <span className="pixel text-xs text-accent-text">PLAYER PROFILE</span>
          <h1 id="player-title" className="font-display text-[26px] break-words">
            {user ? user.name : 'My profile'}
          </h1>
          <p className="text-sm text-muted">Points to give and XP to spend are separate: you give the first, you redeem the second.</p>
        </div>
      </section>

      <Balances allowance={allowance.ok ? allowance.data : null} points={points.ok ? points.data : null} timeZone={timeZone} />

      <MyRequests requests={requests.ok ? requests.data : null} timeZone={timeZone} />

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
        <KudoList side="received" page={received.ok ? received.data : null} timeZone={timeZone} />
        <KudoList side="given" page={given.ok ? given.data : null} timeZone={timeZone} />
      </div>
    </div>
  )
}
