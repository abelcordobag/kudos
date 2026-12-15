import { makeContainer } from '@/lib/infra/composition/container'
import { MyRequests } from '../../_components/profile/MyRequests'
import { handleListMyRedemptions } from '../../_server/redemption'
import { requireSignedIn } from '../../_shell/currentUser'
import { myPoints } from '../../_shell/myPoints'

export const metadata = { title: 'My profile · Kudos' }

/** For now the profile shows the person's XP and requests; allowance and kudos history come with the profile work order. */
export default async function ProfilePage() {
  const me = await requireSignedIn()
  const container = makeContainer()
  const [requests, points] = await Promise.all([handleListMyRedemptions(container.listMyRedemptions), myPoints()])

  return (
    <div className="flex flex-col gap-6">
      <div>
        <span className="pixel text-xs text-accent-text">MY PROFILE</span>
        <h1 className="mt-1 font-display text-[26px]">{me.kind === 'signedIn' ? me.user.name : 'My profile'}</h1>
      </div>
      <MyRequests points={points.ok ? points.data : null} requests={requests.ok ? requests.data : null} timeZone={container.config.timeZone} />
    </div>
  )
}
