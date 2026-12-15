import { Placeholder } from '../../_components/Placeholder'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'Rewards · Kudos' }

export default async function RewardsPage() {
  await requireSignedIn()
  return <Placeholder title="Rewards">The rewards catalog will appear here.</Placeholder>
}
