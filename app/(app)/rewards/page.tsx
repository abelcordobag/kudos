import { makeContainer } from '@/lib/infra/composition/container'
import { ProblemMessage } from '../../_components/ProblemMessage'
import { RewardShop } from '../../_components/rewards/RewardShop'
import { shopType } from '../../_server/shop'
import { handleListRewardCatalog } from '../../_server/welcome'
import { requireSignedIn } from '../../_shell/currentUser'
import { myPoints } from '../../_shell/myPoints'

export const metadata = { title: 'Rewards · Kudos' }

export default async function RewardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSignedIn()
  const type = shopType((await searchParams).type)
  const [catalog, points] = await Promise.all([handleListRewardCatalog(makeContainer().listRewardCatalog), myPoints()])

  if (!catalog.ok) {
    return <ProblemMessage title="Something went wrong">The rewards could not be loaded. Please try again.</ProblemMessage>
  }

  return <RewardShop key={type ?? 'all'} initialRewards={catalog.data} initialPoints={points.ok ? points.data : null} type={type} />
}
